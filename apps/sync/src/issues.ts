import * as Y from "yjs";

import { getDocumentOwnerId, upsertIssues } from "@side-dot/db";
import { getValidAccessToken } from "@side-dot/db/tokens";
import {
  FRAGMENT_NAME,
  ISSUE_LINK_MARK,
  ISSUES_MAP_NAME,
  UUID,
  type IssueEntry,
} from "@side-dot/shared";

import { RoomDrifts } from "./drifts.ts";
import { fetchIssues, type LinearIssue } from "./linear.ts";

const ISSUE_ID_ATTR = "issueId";
const DEBOUNCE_MS = 1_000; // 1 second
const PERMANENT_FAILURES = new Set(["refresh_rejected"]);
const ORIGIN = Symbol("issues");
const roomsByIssue = new Map<string, Set<string>>();

export function roomsWithIssue(issueId: string): ReadonlySet<string> {
  return roomsByIssue.get(issueId) ?? new Set();
}

function addToIndex(issueId: string, room: string) {
  let rooms = roomsByIssue.get(issueId);
  if (!rooms) roomsByIssue.set(issueId, (rooms = new Set()));
  rooms.add(room);
}

function removeFromIndex(issueId: string, room: string) {
  const rooms = roomsByIssue.get(issueId);
  rooms?.delete(room);
  if (rooms?.size === 0) roomsByIssue.delete(issueId);
}

function isIssueLink(attribute: string): boolean {
  return (
    attribute === ISSUE_LINK_MARK ||
    attribute.startsWith(`${ISSUE_LINK_MARK}--`)
  );
}

function findIssueIds(attributes: object | undefined): Set<string> {
  const ids = new Set<string>();
  for (const [name, value] of Object.entries(attributes ?? {})) {
    const id = isIssueLink(name) ? value?.[ISSUE_ID_ATTR] : undefined;
    if (typeof id === "string" && UUID.test(id)) ids.add(id.toLowerCase());
  }
  return ids;
}

// Returns the text linked to each issue, with separate ranges joined by "\n"
export function extractLinkedText(
  fragment: Y.XmlFragment,
): Map<string, string> {
  const ranges = new Map<string, string[]>();
  const visit = (parent: Y.XmlFragment | Y.XmlElement) => {
    for (const child of parent.toArray()) {
      if (child instanceof Y.XmlText) {
        let open = new Set<string>();
        for (const op of child.toDelta() as {
          insert?: unknown;
          attributes?: object;
        }[]) {
          const text = op.insert;
          if (typeof text !== "string") {
            open = new Set();
            continue;
          }
          const ids = findIssueIds(op.attributes);
          for (const id of ids) {
            let list = ranges.get(id);
            if (!list) ranges.set(id, (list = []));
            if (open.has(id)) list[list.length - 1] += text;
            else list.push(text);
          }
          open = ids;
        }
      } else if (child instanceof Y.XmlElement) {
        visit(child);
      }
    }
  };
  visit(fragment);
  return new Map([...ranges].map(([id, list]) => [id, list.join("\n")]));
}

export function extractIssueIds(fragment: Y.XmlFragment): Set<string> {
  return new Set(extractLinkedText(fragment).keys());
}

function toEntries(
  ids: string[],
  issues: LinearIssue[] | null,
): Map<string, IssueEntry> {
  const found = new Map(issues?.map((issue) => [issue.id, issue]));
  return new Map(
    ids.map((id): [string, IssueEntry] => {
      if (!issues) return [id, { loadState: "error" }];
      const issue = found.get(id);
      if (!issue) return [id, { loadState: "not_found" }];
      return [
        id,
        {
          loadState: "ok",
          identifier: issue.identifier,
          title: issue.title,
          status: issue.status,
          stateColor: issue.stateColor,
          url: issue.url,
        },
      ];
    }),
  );
}

function isSame(a: IssueEntry | undefined, b: IssueEntry): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
}

export class RoomIssues {
  private readonly map: Y.Map<IssueEntry>;
  private readonly fragment: Y.XmlFragment;
  private readonly loading = new Set<string>();
  private readonly drifts: RoomDrifts;
  private ownerId?: Promise<string | null>;
  private timer?: NodeJS.Timeout;
  private destroyed = false;

  constructor(
    private readonly name: string,
    private readonly doc: Y.Doc,
  ) {
    this.map = doc.getMap(ISSUES_MAP_NAME);
    this.fragment = doc.getXmlFragment(FRAGMENT_NAME);
    this.drifts = new RoomDrifts(name, doc, async (id) => {
      const result = await this.fetch([id]);
      return Array.isArray(result) ? (result[0]?.status ?? null) : null;
    });
    for (const id of this.map.keys()) addToIndex(id, name);

    this.map.observe(this.onMapChange);
    this.fragment.observeDeep(this.onDocumentChange);
    void this.loadAll();
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.timer);
    this.drifts.destroy();
    this.map.unobserve(this.onMapChange);
    this.fragment.unobserveDeep(this.onDocumentChange);
    for (const id of this.map.keys()) removeFromIndex(id, this.name);
  }

  private write(change: () => void) {
    if (this.destroyed) return;
    this.doc.transact(change, ORIGIN);
  }

  private onMapChange = (event: Y.YMapEvent<IssueEntry>) => {
    if (event.transaction.origin !== ORIGIN) {
      console.warn(`[issues] room=${this.name} reverted a client change`);
      this.write(() => {
        event.changes.keys.forEach((change, id) => {
          if (change.action === "add") this.map.delete(id);
          else this.map.set(id, change.oldValue);
        });
      });
      return;
    }
    event.changes.keys.forEach((change, id) => {
      if (change.action === "add") addToIndex(id, this.name);
      if (change.action === "delete") removeFromIndex(id, this.name);
    });
  };

  private onDocumentChange = () => {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.loadNew(), DEBOUNCE_MS);
  };

  private async loadAll() {
    const linkedText = extractLinkedText(this.fragment);
    this.write(() => {
      for (const id of [...this.map.keys()]) {
        if (!linkedText.has(id)) this.map.delete(id);
      }
    });
    await Promise.all([
      this.drifts.updateSpec(linkedText),
      this.load([...linkedText.keys()]),
    ]);
  }

  private async loadNew() {
    const linkedText = extractLinkedText(this.fragment);
    const ids = [...linkedText.keys()].filter((id) => !this.map.has(id));
    await Promise.all([this.drifts.updateSpec(linkedText), this.load(ids)]);
  }

  private async load(requested: string[]) {
    const ids = requested.filter((id) => !this.loading.has(id));
    if (ids.length === 0) return;

    for (const id of ids) this.loading.add(id);
    this.write(() => {
      for (const id of ids) {
        if (!this.map.has(id)) this.map.set(id, { loadState: "loading" });
      }
    });

    try {
      const result = await this.fetch(ids);
      if (result === "permanent_failure") {
        this.write(() => {
          for (const id of this.map.keys()) {
            this.map.set(id, { loadState: "error" });
          }
        });
        return;
      }
      this.write(() => {
        for (const [id, entry] of toEntries(ids, result)) {
          const current = this.map.get(id);
          if (entry.loadState === "error" && current?.loadState === "ok") {
            continue;
          }
          if (!isSame(current, entry)) this.map.set(id, entry);
        }
      });
      if (result) {
        await Promise.all([
          this.save(result),
          this.drifts.updateIssues(result),
        ]);
      }
    } finally {
      for (const id of ids) this.loading.delete(id);
    }
  }

  private async save(issues: LinearIssue[]) {
    try {
      await upsertIssues(issues);
    } catch (err) {
      console.error(`[issues] room=${this.name} save failed`, err);
    }
  }

  private async fetch(
    ids: string[],
  ): Promise<LinearIssue[] | null | "permanent_failure"> {
    try {
      this.ownerId ??= getDocumentOwnerId(this.name);
      const ownerId = await this.ownerId;
      if (!ownerId) return null;

      const token = await getValidAccessToken(ownerId);
      if (!token.ok) {
        return PERMANENT_FAILURES.has(token.reason)
          ? "permanent_failure"
          : null;
      }
      return await fetchIssues(token.token, ids);
    } catch (err) {
      this.ownerId = undefined;
      console.error(`[issues] room=${this.name} load failed`, err);
      return null;
    }
  }
}
