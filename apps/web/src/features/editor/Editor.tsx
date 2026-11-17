"use client";

import { baseKeymap } from "prosemirror-commands";
import { undoInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { redo, undo, ySyncPlugin, yUndoPlugin } from "y-prosemirror";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";

import { Button, Dropdown } from "@essenti/ui";
import {
  ISSUE_LINK_MARK,
  ISSUES_MAP_NAME,
  type IssueEntry,
} from "@side-dot/shared";

import DriftCard from "./DriftCard";
import { headingRules } from "./headings";
import { highlightIssue, issueHighlight } from "./issueHighlight";
import IssueSearch, { type IssueResult } from "./IssueSearch";
import LinkedIssues from "./LinkedIssues";
import { titleMeta } from "./meta";
import { FRAGMENT_NAME, schema } from "./schema";
import { sideBlocks, type SideBlock } from "./sideBlocks";
import SyncedIssueIndicator from "./SyncedIssueIndicator";
import SyncedIssueList from "./SyncedIssueList";
import { titlePlaceholder } from "./title";

import "prosemirror-view/style/prosemirror.css";

import styles from "./Editor.module.css";

const SYNC_URL = process.env.NEXT_PUBLIC_SYNC_URL!;
const TOKEN_REFRESH_MS = 4 * 60 * 1000; // 4 minutes, before the 5-minute expiry

function canLinkIssue(state: EditorState): boolean {
  const { from, to, empty } = state.selection;
  if (empty) return false;
  const type = state.schema.marks[ISSUE_LINK_MARK];
  let allowed = false;
  state.doc.nodesBetween(from, to, (node, _pos, parent) => {
    if (allowed) return false;
    if (node.isText && parent?.type.allowsMarkType(type)) allowed = true;
  });
  return allowed;
}

function linkedIssueIds(state: EditorState): string[] {
  const ids = new Set<string>();
  state.doc.descendants((node) => {
    for (const mark of node.marks) {
      if (mark.type.name === ISSUE_LINK_MARK) ids.add(mark.attrs.issueId);
    }
  });
  return [...ids];
}

function isSameSideBlocks(a: SideBlock[], b: SideBlock[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (block, index) =>
        block.element === b[index].element &&
        block.ids.join() === b[index].ids.join(),
    )
  );
}

type Props = {
  documentId: string;
  token: string;
  meta: ReactNode;
};

export default function Editor({ documentId, token, meta }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const [canLink, setCanLink] = useState(false);
  const [linkedIds, setLinkedIds] = useState<string[]>([]);
  const [entries, setEntries] = useState<Record<string, IssueEntry>>({});
  const [metaElement, setMetaElement] = useState<HTMLElement | null>(null);
  const [blocks, setBlocks] = useState<SideBlock[]>([]);

  const linkIssue = (issue: IssueResult) => {
    const view = viewRef.current;
    if (!view || !canLinkIssue(view.state)) return;
    const { from, to } = view.state.selection;
    const mark = schema.marks[ISSUE_LINK_MARK].create({ issueId: issue.id });
    view.dispatch(view.state.tr.addMark(from, to, mark));
    view.focus();
  };

  const handleIssueHover = (id: string | null) => {
    if (viewRef.current) highlightIssue(viewRef.current, id);
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(SYNC_URL, documentId, ydoc, {
      params: { token },
    });
    const fragment = ydoc.getXmlFragment(FRAGMENT_NAME);
    const metaElement = document.createElement("div");
    setMetaElement(metaElement);

    const refreshToken = async () => {
      try {
        const response = await fetch(`/api/sync-token?doc=${documentId}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const { token } = (await response.json()) as { token: string };
        // The next reconnect uses the new token
        provider.params = { token };
      } catch {
        // Ignore network errors; the next reconnect will try again
      }
    };
    const refreshTimer = setInterval(refreshToken, TOKEN_REFRESH_MS);
    provider.on("connection-close", refreshToken);

    const state = EditorState.create({
      schema,
      plugins: [
        ySyncPlugin(fragment),
        yUndoPlugin(),
        keymap({
          "Mod-z": undo,
          "Mod-Shift-z": redo,
          "Mod-y": redo,
          Backspace: undoInputRule,
        }),
        headingRules(schema),
        keymap(baseKeymap),
        titlePlaceholder(),
        titleMeta(metaElement),
        issueHighlight(),
        sideBlocks((next) =>
          setBlocks((prev) => (isSameSideBlocks(prev, next) ? prev : next)),
        ),
      ],
    });

    const view = new EditorView(containerRef.current, {
      state,
      dispatchTransaction(this: EditorView, tr) {
        const next = this.state.apply(tr);
        this.updateState(next);
        setCanLink(canLinkIssue(next));
        if (tr.docChanged) {
          const ids = linkedIssueIds(next);
          setLinkedIds((prev) => (prev.join() === ids.join() ? prev : ids));
        }
      },
    });
    viewRef.current = view;
    view.focus();
    // Only the sync server writes this map, so its values are trusted
    const issues = ydoc.getMap<IssueEntry>(ISSUES_MAP_NAME);
    const updateEntries = () => setEntries(issues.toJSON());
    issues.observe(updateEntries);

    return () => {
      clearInterval(refreshTimer);
      issues.unobserve(updateEntries);
      viewRef.current = null;
      view.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [documentId, token]);

  return (
    <div>
      <IssueSearch canSelect={canLink} onSelect={linkIssue} />
      <div ref={containerRef} className={styles.editor} />
      <LinkedIssues ids={linkedIds} entries={entries} />
      {metaElement && createPortal(meta, metaElement)}
      {blocks.map(({ element, ids }, index) =>
        createPortal(
          <>
            {/* TEMP: drift card preview with mock content */}
            {ids.slice(0, 1).flatMap((id) => {
              const entry = entries[id];
              if (entry?.loadState !== "ok") return [];
              return (
                <DriftCard
                  key={id}
                  className={styles.driftCard}
                  issue={entry}
                  page={1}
                  count={2}
                  action={<Button>Update issue</Button>}
                >
                  <p style={{ margin: 0 }}>
                    Description: <s>five</s> → ten
                  </p>
                </DriftCard>
              );
            })}
            <Dropdown
              openOn="hover"
              trigger={<SyncedIssueIndicator ids={ids} entries={entries} />}
              onToggle={(event) => {
                if (event.newState === "closed") handleIssueHover(null);
              }}
            >
              <SyncedIssueList
                ids={ids}
                entries={entries}
                onHoverChange={handleIssueHover}
              />
            </Dropdown>
          </>,
          element,
          index,
        ),
      )}
    </div>
  );
}
