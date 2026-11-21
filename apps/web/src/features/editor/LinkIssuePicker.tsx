import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import {
  Button,
  Kbd,
  MenuGroupLabel,
  MenuItem,
  Popover,
  SearchField,
  StatusDot,
} from "@essenti/ui";
import { ISSUE_LINK_MARK } from "@side-dot/shared";

import type { IssueSearchResult } from "@/auth/linear";
import { parseIssueIdentifier } from "@/lib/linear/issueIdentifier";

import { statusDotProps } from "./issue";
import styles from "./LinkIssuePicker.module.css";
import { TOOLBAR_ATTRIBUTE } from "./selectionToolbarPlugin";

export type PickerRange = { from: number; to: number };

export type PickerPosition = { top: number; left: number };

type Props = {
  view: EditorView;
  getRange: () => PickerRange | null;
  position: PickerPosition;
  onClose: () => void;
};

type Group = { label: string; issues: IssueSearchResult[] };

type Sections = {
  current: number;
  headings: string[];
  byIssue: Map<string, Set<number>>;
};

const WIDTH = 400;
const GAP_BELOW = 10;
const OFFSET_LEFT = 12;
const EDGE = 16;
const DEBOUNCE_MS = 250;
const GROUP_SIZE = 3;
const RESULTS_SIZE = 8;
const SUGGEST_WORDS = 4;
const CLOSE_AFTER_MS = 1_600;

async function fetchIssues(q: string): Promise<IssueSearchResult[]> {
  const response = await fetch(`/api/linear/issues?q=${encodeURIComponent(q)}`);
  if (!response.ok) throw new Error(`issue search failed: ${response.status}`);
  const body = (await response.json()) as { issues: IssueSearchResult[] };
  return body.issues;
}

// Long selections are searched by their longest words
function toSuggestQuery(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= SUGGEST_WORDS) return words.join(" ");
  return [...words]
    .sort((a, b) => b.length - a.length)
    .slice(0, SUGGEST_WORDS)
    .join(" ");
}

function findSections(doc: Node, position: number): Sections {
  const headings: string[] = [];
  const byIssue = new Map<string, Set<number>>();
  let current = 0;
  doc.forEach((node, offset) => {
    if (node.type.name === "heading" || headings.length === 0) {
      headings.push(node.type.name === "heading" ? node.textContent : "");
    }
    const index = headings.length - 1;
    if (offset <= position) current = index;
    node.descendants((child) => {
      for (const mark of child.marks) {
        if (mark.type.name !== ISSUE_LINK_MARK) continue;
        const id: string = mark.attrs.issueId;
        if (!byIssue.has(id)) byIssue.set(id, new Set());
        byIssue.get(id)?.add(index);
      }
    });
  });
  return { current, headings, byIssue };
}

function describe(issue: IssueSearchResult, sections: Sections): string | null {
  const linked = sections.byIssue.get(issue.id);
  if (!linked) return null;
  if (linked.has(sections.current)) return "Linked here";
  const [index] = linked;
  const heading = sections.headings[index];
  return heading ? `In ${heading}` : "In another section";
}

export function placePicker(
  view: EditorView,
  range: PickerRange,
  container: HTMLElement,
): PickerPosition {
  const start = view.coordsAtPos(range.from, 1);
  const end = view.coordsAtPos(range.to, -1);
  const box = container.getBoundingClientRect();
  const doc = view.dom.getBoundingClientRect();
  const paddingRight = parseFloat(getComputedStyle(view.dom).paddingRight);
  const min = doc.left - box.left + EDGE;
  const max = doc.right - paddingRight - box.left - WIDTH - EDGE;
  return {
    top: Math.max(start.bottom, end.bottom) - box.top + GAP_BELOW,
    left: Math.max(min, Math.min(start.left - box.left - OFFSET_LEFT, max)),
  };
}

export default function LinkIssuePicker({
  view,
  getRange,
  position,
  onClose,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const latest = useRef(0);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState(false);
  const [active, setActive] = useState(0);
  const [linked, setLinked] = useState<IssueSearchResult | null>(null);
  const [sections] = useState(() => {
    const range = getRange();
    return findSections(view.state.doc, range?.from ?? 0);
  });
  const [suggestQuery] = useState(() => {
    const range = getRange();
    if (!range) return "";
    return toSuggestQuery(
      view.state.doc.textBetween(range.from, range.to, " "),
    );
  });

  const issues = groups?.flatMap((group) => group.issues) ?? [];

  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: "nearest" });
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as globalThis.Node)) {
        onClose();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [onClose]);

  // Suggested and recent issues while the query is empty, results otherwise
  useEffect(() => {
    const request = ++latest.current;
    const q = query.trim();
    const load = async (): Promise<Group[]> => {
      if (q) {
        const results = await fetchIssues(q);
        return [{ label: "Results", issues: results.slice(0, RESULTS_SIZE) }];
      }
      const [suggested, recent] = await Promise.all([
        suggestQuery ? fetchIssues(suggestQuery) : Promise.resolve([]),
        fetchIssues(""),
      ]);
      const top = suggested.slice(0, GROUP_SIZE);
      const ids = new Set(top.map((issue) => issue.id));
      return [
        { label: "Suggested from your selection", issues: top },
        {
          label: "Recent",
          issues: recent
            .filter((issue) => !ids.has(issue.id))
            .slice(0, GROUP_SIZE),
        },
      ].filter((group) => group.issues.length > 0);
    };
    const timer = setTimeout(
      () => {
        load()
          .then((next) => {
            if (request !== latest.current) return;
            setGroups(next);
            setError(false);
            setActive(0);
          })
          .catch(() => {
            if (request === latest.current) setError(true);
          });
      },
      q ? DEBOUNCE_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [query, suggestQuery]);

  useEffect(() => {
    rowRefs.current[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  useEffect(() => {
    if (!linked) return;
    const timer = setTimeout(onClose, CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [linked, onClose]);

  const markFor = (issue: IssueSearchResult) =>
    view.state.schema.marks[ISSUE_LINK_MARK].create({ issueId: issue.id });

  const handlePick = (issue: IssueSearchResult) => {
    const range = getRange();
    if (!range) return;
    view.dispatch(view.state.tr.addMark(range.from, range.to, markFor(issue)));
    setLinked(issue);
  };

  const handleUndo = () => {
    const range = getRange();
    if (range && linked) {
      view.dispatch(
        view.state.tr.removeMark(range.from, range.to, markFor(linked)),
      );
    }
    onClose();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (linked || issues.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + issues.length) % issues.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const issue = issues[active];
      if (issue) handlePick(issue);
    }
  };

  const q = query.trim();
  const identifier = parseIssueIdentifier(q);
  let empty: string | null = null;
  if (error) empty = "Couldn't load issues.";
  else if (groups && issues.length === 0) {
    if (identifier) {
      empty = `${identifier} isn't in Linear, or you can't see it.`;
    } else if (q) empty = `No issues match "${q}".`;
    else empty = "No recent issues.";
  }

  let row = 0;
  return (
    <Popover
      ref={rootRef}
      {...{ [TOOLBAR_ATTRIBUTE]: "" }}
      className={styles.root}
      top={position.top}
      left={position.left}
      onKeyDown={handleKeyDown}
    >
      {linked ? (
        <div className={styles.linked}>
          <StatusDot variant="success" />
          <p className={styles.linkedText}>
            Linked {linked.identifier} · {linked.title}
          </p>
          <Button variant="ghost" size="sm" onClick={handleUndo}>
            Undo
          </Button>
        </div>
      ) : (
        <>
          <div className={styles.search}>
            <SearchField
              ref={inputRef}
              placeholder="Search issues or paste a Linear link"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className={styles.results}>
            {groups?.map((group) => (
              <div key={group.label}>
                <MenuGroupLabel>{group.label}</MenuGroupLabel>
                {group.issues.map((issue) => {
                  const index = row++;
                  const meta = describe(issue, sections);
                  return (
                    <MenuItem
                      key={issue.id}
                      ref={(element) => {
                        rowRefs.current[index] = element;
                      }}
                      active={index === active}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => handlePick(issue)}
                    >
                      <StatusDot
                        size="sm"
                        {...statusDotProps(issue.status, issue.stateColor)}
                      />
                      <span className={styles.identifier}>
                        {issue.identifier}
                      </span>
                      <span className={styles.title}>{issue.title}</span>
                      {meta && <span className={styles.meta}>{meta}</span>}
                    </MenuItem>
                  );
                })}
              </div>
            ))}
            {empty && <p className={styles.empty}>{empty}</p>}
          </div>
          <div className={styles.footer}>
            <span className={styles.hint}>
              <Kbd>↑↓</Kbd> move
            </span>
            <span className={styles.hint}>
              <Kbd>↵</Kbd> link
            </span>
          </div>
        </>
      )}
    </Popover>
  );
}
