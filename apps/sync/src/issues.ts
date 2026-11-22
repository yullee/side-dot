import * as Y from "yjs";

import { getDocumentOwnerId, upsertIssues } from "@side-dot/db";
import { getValidAccessToken } from "@side-dot/db/tokens";
import {
  FRAGMENT_NAME,
  ISSUES_MAP_NAME,
  type IssueEntry,
} from "@side-dot/shared";
import { extractLinkedText } from "@side-dot/shared/linked-text";

import { RoomDrifts } from "./drifts.ts";
import { fetchIssues, type LinearIssue } from "./linear.ts";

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
  private readonly refetchQueue = new Set<string>();
  readonly drifts: RoomDrifts;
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
    const ids = new Set([
      ...linkedText.keys(),
      ...(await this.drifts.getIssueIds()),
    ]);
    this.write(() => {
      for (const id of [...this.map.keys()]) {
        if (!ids.has(id)) this.map.delete(id);
      }
    });
    await Promise.all([
      this.drifts.updateSpec(linkedText),
      this.load([...ids]),
    ]);
  }

  async unlink(issueId: string) {
    await this.drifts.unlink(issueId);
    this.write(() => this.map.delete(issueId));
  }

  async refetch(issueId: string) {
    if (!this.map.has(issueId)) return;
    if (this.loading.has(issueId)) {
      this.refetchQueue.add(issueId);
      return;
    }
    await this.load([issueId]);
  }

  markRemoved(issueId: string) {
    if (!this.map.has(issueId)) return;
    if (this.loading.has(issueId)) this.refetchQueue.add(issueId);
    this.write(() => this.map.set(issueId, { loadState: "not_found" }));
  }

  private async loadNew() {
    const linkedText = extractLinkedText(this.fragment);
    const spec = this.drifts.updateSpec(linkedText);
    const ids = [...linkedText.keys()].filter(
      (id) => !this.map.has(id) && !this.drifts.isUnlinked(id),
    );
    await Promise.all([spec, this.load(ids)]);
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
    const queued = ids.filter((id) => this.refetchQueue.delete(id));
    if (queued.length > 0 && !this.destroyed) await this.load(queued);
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
