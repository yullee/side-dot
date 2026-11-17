import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

import { ISSUE_LINK_MARK } from "@side-dot/shared";

import styles from "./Editor.module.css";

const key = new PluginKey<string | null>("issueHighlight");

export function highlightIssue(view: EditorView, id: string | null) {
  if (key.getState(view.state) === id) return;
  view.dispatch(view.state.tr.setMeta(key, id));
}

// Highlights all text linked to the issue
export function issueHighlight() {
  return new Plugin<string | null>({
    key,
    state: {
      init: () => null,
      apply: (tr, prev) => {
        const next: string | null | undefined = tr.getMeta(key);
        return next === undefined ? prev : next;
      },
    },
    props: {
      decorations(state) {
        const id = key.getState(state);
        if (!id) return null;
        const ranges: { from: number; to: number }[] = [];

        state.doc.descendants((node, pos) => {
          const linked = node.marks.some(
            (mark) =>
              mark.type.name === ISSUE_LINK_MARK && mark.attrs.issueId === id,
          );
          if (!linked) return;
          const last = ranges[ranges.length - 1];
          if (last?.to === pos) last.to = pos + node.nodeSize;
          else ranges.push({ from: pos, to: pos + node.nodeSize });
        });

        return DecorationSet.create(
          state.doc,
          ranges.map(({ from, to }) =>
            Decoration.inline(from, to, { class: styles.highlight }),
          ),
        );
      },
    },
  });
}
