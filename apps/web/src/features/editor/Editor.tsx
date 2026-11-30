"use client";

import { baseKeymap } from "prosemirror-commands";
import { undoInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { redo, undo, ySyncPlugin, yUndoPlugin } from "y-prosemirror";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";

import { Avatar } from "@essenti/ui";
import {
  DRIFTS_MAP_NAME,
  ISSUE_LINK_MARK,
  ISSUES_MAP_NAME,
  type DriftDiff,
  type DriftEntry,
  type IssueEntry,
  type PresenceUser,
  type ReviewRequest,
} from "@side-dot/shared";

import { bindPresence } from "@/features/presence/presence";
import {
  cursorLabels,
  presenceGutter,
  remoteCursors,
  sectionTracker,
  type GutterSlot,
} from "@/features/presence/presencePlugins";
import { useSetPresence } from "@/features/presence/PresenceProvider";

import DeletedTextSideBlock from "./DeletedTextSideBlock";
import type { ActionOutcome } from "./DriftCards";
import { headingRules } from "./headings";
import { highlightIssue, issueHighlight } from "./issueHighlight";
import LinkedIssues from "./LinkedIssues";
import LinkIssuePicker, {
  placePicker,
  type PickerPosition,
  type PickerRange,
} from "./LinkIssuePicker";
import { titleMeta } from "./meta";
import { pickerSelection, showPickerSelection } from "./pickerSelection";
import { FRAGMENT_NAME, schema } from "./schema";
import SelectionToolbar from "./SelectionToolbar";
import {
  dismissSelectionToolbar,
  selectionToolbar,
  type SelectionRect,
} from "./selectionToolbarPlugin";
import SideBlock from "./SideBlock";
import { sideBlocks, type SideBlockSlot } from "./sideBlocks";
import { titlePlaceholder } from "./title";

import "prosemirror-view/style/prosemirror.css";

import styles from "./Editor.module.css";

const SYNC_URL = process.env.NEXT_PUBLIC_SYNC_URL!;
const SYNC_HTTP_URL = SYNC_URL.replace(/^ws/, "http");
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

function isSameSlots(a: SideBlockSlot[], b: SideBlockSlot[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (slot, index) =>
        slot.element === b[index].element &&
        slot.ids.join() === b[index].ids.join(),
    )
  );
}

function isSameGutter(a: GutterSlot[], b: GutterSlot[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (slot, index) =>
        slot.element === b[index].element &&
        JSON.stringify(slot.user) === JSON.stringify(b[index].user),
    )
  );
}

type Props = {
  documentId: string;
  token: string;
  user: PresenceUser;
  meta: ReactNode;
};

export default function Editor({ documentId, token, user, meta }: Props) {
  const { id: userId, name: userName, avatarUrl: userAvatarUrl } = user;
  const containerRef = useRef<HTMLDivElement>(null);
  const deletedTextRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const pickerRangeRef = useRef<PickerRange | null>(null);
  const [picker, setPicker] = useState<{
    view: EditorView;
    position: PickerPosition;
  } | null>(null);
  const [selectionRect, setSelectionRect] = useState<SelectionRect | null>(
    null,
  );
  const viewRef = useRef<EditorView>(null);
  const tokenRef = useRef(token);
  const refreshTokenRef = useRef<() => Promise<boolean>>(null);
  const [linkedIds, setLinkedIds] = useState<string[]>([]);
  const [issues, setIssues] = useState<Record<string, IssueEntry>>({});
  const [drifts, setDrifts] = useState<Record<string, DriftEntry>>({});
  const [metaElement, setMetaElement] = useState<HTMLElement | null>(null);
  const [fragment, setFragment] = useState<Y.XmlFragment | null>(null);
  const [slots, setSlots] = useState<SideBlockSlot[]>([]);
  const [pendingUnlinks, setPendingUnlinks] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [gutterSlots, setGutterSlots] = useState<GutterSlot[]>([]);
  const setPresence = useSetPresence();

  const openPicker = () => {
    const view = viewRef.current;
    const container = bodyRef.current;
    if (!view || !container || !canLinkIssue(view.state)) return;
    const { from, to } = view.state.selection;
    const range = { from, to };
    pickerRangeRef.current = range;
    setPicker({ view, position: placePicker(view, range, container) });
    showPickerSelection(view, range);
  };

  const getPickerRange = useCallback(() => pickerRangeRef.current, []);
  const closePicker = useCallback(() => {
    pickerRangeRef.current = null;
    setPicker(null);
    setSelectionRect(null);
    const view = viewRef.current;
    if (!view) return;
    showPickerSelection(view, null);
    view.focus();
    dismissSelectionToolbar(view);
  }, []);

  const unlinkIssue = async (issueId: string) => {
    const view = viewRef.current;
    if (!view) return;
    const { tr } = view.state;
    view.state.doc.descendants((node, pos) => {
      for (const mark of node.marks) {
        if (
          mark.type.name === ISSUE_LINK_MARK &&
          mark.attrs.issueId === issueId
        ) {
          tr.removeMark(pos, pos + node.nodeSize, mark);
        }
      }
    });
    view.dispatch(tr);
    highlightIssue(view, null);

    setPendingUnlinks((prev) => new Set(prev).add(issueId));
    try {
      const response = await fetchSync(
        `/documents/${documentId}/issues/${issueId}/unlink`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`unlink request failed: ${response.status}`);
      }
    } catch (err) {
      console.error(err);
      setPendingUnlinks((prev) => {
        const next = new Set(prev);
        next.delete(issueId);
        return next;
      });
    }
  };

  const visibleDrifts = Object.fromEntries(
    Object.entries(drifts).filter(([id]) => !pendingUnlinks.has(id)),
  );

  const handleIssueHover = (id: string | null) => {
    if (viewRef.current) highlightIssue(viewRef.current, id);
  };

  // Retries once with a refreshed token on 401
  const fetchSync = async (path: string, init: RequestInit = {}) => {
    const send = () =>
      fetch(`${SYNC_HTTP_URL}${path}`, {
        ...init,
        cache: "no-store",
        headers: {
          ...init.headers,
          Authorization: `Bearer ${tokenRef.current}`,
        },
      });
    const response = await send();
    if (response.status !== 401) return response;
    const refreshed = await refreshTokenRef.current?.();
    return refreshed ? send() : response;
  };

  // Returns null when the issue no longer has drift
  const loadDiff = async (issueId: string): Promise<DriftDiff | null> => {
    const response = await fetchSync(
      `/documents/${documentId}/issues/${issueId}/diff`,
    );
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error(`diff request failed: ${response.status}`);
    return response.json();
  };

  const sendDriftAction = async (
    issueId: string,
    action: "review" | "comment",
    body: ReviewRequest | DriftEntry,
  ): Promise<ActionOutcome> => {
    try {
      const response = await fetchSync(
        `/documents/${documentId}/issues/${issueId}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (response.ok) return "ok";
      const { error } = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      switch (error) {
        case "in_progress":
          return "ok";
        case "drift_changed":
        case "no_access":
        case "linear_error":
          return error;
        case "missing_scope":
        case "reauth_required":
          return "reauth_required";
        default:
          return "error";
      }
    } catch {
      return "error";
    }
  };

  const reviewDrift = (issueId: string, request: ReviewRequest) =>
    sendDriftAction(issueId, "review", request);

  const commentOnIssue = (issueId: string, seen: DriftEntry) =>
    sendDriftAction(issueId, "comment", seen);

  useEffect(() => {
    if (!containerRef.current) return;

    tokenRef.current = token;
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(SYNC_URL, documentId, ydoc, {
      params: { token },
    });
    const { awareness } = provider;
    const fragment = ydoc.getXmlFragment(FRAGMENT_NAME);
    const metaElement = document.createElement("div");
    setMetaElement(metaElement);
    setFragment(fragment);

    // Returns whether the token was refreshed
    const refreshToken = async () => {
      try {
        const response = await fetch(`/api/sync-token?doc=${documentId}`, {
          cache: "no-store",
        });
        if (!response.ok) return false;
        const { token } = (await response.json()) as { token: string };
        tokenRef.current = token;
        // The next reconnect uses the new token
        provider.params = { token };
        return true;
      } catch {
        // Ignore network errors; the next reconnect will try again
        return false;
      }
    };
    refreshTokenRef.current = refreshToken;
    const refreshTimer = setInterval(refreshToken, TOKEN_REFRESH_MS);
    provider.on("connection-close", refreshToken);

    const state = EditorState.create({
      schema,
      plugins: [
        ySyncPlugin(fragment),
        remoteCursors(awareness, userId),
        cursorLabels(awareness),
        sectionTracker(awareness),
        presenceGutter(awareness, userId, (next) =>
          setGutterSlots((prev) => (isSameGutter(prev, next) ? prev : next)),
        ),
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
        selectionToolbar(canLinkIssue, setSelectionRect),
        titleMeta(metaElement),
        issueHighlight(),
        pickerSelection(),
        sideBlocks(
          (next) => setSlots((prev) => (isSameSlots(prev, next) ? prev : next)),
          deletedTextRef.current,
        ),
      ],
    });

    const view = new EditorView(containerRef.current, {
      state,
      dispatchTransaction(this: EditorView, tr) {
        if (this.isDestroyed) return;
        const next = this.state.apply(tr);
        this.updateState(next);
        const range = pickerRangeRef.current;
        if (range && tr.docChanged) {
          pickerRangeRef.current = {
            from: tr.mapping.map(range.from, 1),
            to: tr.mapping.map(range.to, -1),
          };
        }
        if (tr.docChanged) {
          const ids = linkedIssueIds(next);
          setLinkedIds((prev) => (prev.join() === ids.join() ? prev : ids));
        }
      },
    });
    viewRef.current = view;
    view.focus();
    // Only the sync server writes these maps, so their values are trusted
    const issuesMap = ydoc.getMap<IssueEntry>(ISSUES_MAP_NAME);
    const updateIssues = () => {
      const next = issuesMap.toJSON();
      setIssues(next);
      setPendingUnlinks((prev) => {
        const pending = new Set([...prev].filter((id) => id in next));
        return pending.size === prev.size ? prev : pending;
      });
    };
    issuesMap.observe(updateIssues);
    const driftsMap = ydoc.getMap<DriftEntry>(DRIFTS_MAP_NAME);
    const updateDrifts = () => setDrifts(driftsMap.toJSON());
    driftsMap.observe(updateDrifts);

    const unbindPresence = bindPresence(
      awareness,
      { id: userId, name: userName, avatarUrl: userAvatarUrl },
      setPresence,
    );

    return () => {
      clearInterval(refreshTimer);
      refreshTokenRef.current = null;
      issuesMap.unobserve(updateIssues);
      driftsMap.unobserve(updateDrifts);
      unbindPresence();
      setGutterSlots([]);
      viewRef.current = null;
      view.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [documentId, token, userId, userName, userAvatarUrl, setPresence]);

  return (
    <div>
      <div ref={bodyRef} className={styles.body}>
        <div ref={containerRef} className={styles.editor} />
        <div ref={deletedTextRef} className={styles.deletedText}>
          <DeletedTextSideBlock
            linkedIds={linkedIds}
            issues={issues}
            drifts={visibleDrifts}
            fragment={fragment}
            loadDiff={loadDiff}
            comment={commentOnIssue}
            onUnlink={unlinkIssue}
          />
        </div>
        {picker && (
          <LinkIssuePicker
            view={picker.view}
            position={picker.position}
            getRange={getPickerRange}
            onClose={closePicker}
          />
        )}
      </div>
      <LinkedIssues ids={linkedIds} issues={issues} />
      {metaElement && createPortal(meta, metaElement)}
      {selectionRect && !picker && (
        <SelectionToolbar
          rect={selectionRect}
          onLinkIssue={openPicker}
          onEscape={() => {
            const view = viewRef.current;
            if (!view) return;
            dismissSelectionToolbar(view);
            view.focus();
          }}
        />
      )}
      {gutterSlots.map(({ clientId, element, user: editor }) =>
        createPortal(
          <Avatar
            name={editor.name}
            src={editor.avatarUrl}
            size="xs"
            aria-hidden="true"
            title={`${editor.name} is editing`}
          />,
          element,
          clientId,
        ),
      )}
      {slots.map(({ element, ids }, index) =>
        createPortal(
          <SideBlock
            ids={ids}
            issues={issues}
            drifts={visibleDrifts}
            fragment={fragment}
            loadDiff={loadDiff}
            review={reviewDrift}
            comment={commentOnIssue}
            onIssueHover={handleIssueHover}
            onIssueUnlink={unlinkIssue}
          />,
          element,
          index,
        ),
      )}
    </div>
  );
}
