import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

import styles from "./Editor.module.css";

const key = new PluginKey<DecorationSet>("pickerSelection");

// Pass null to clear it
export function showPickerSelection(
  view: EditorView,
  range: { from: number; to: number } | null,
) {
  view.dispatch(view.state.tr.setMeta(key, range));
}

export function pickerSelection() {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, prev) => {
        const range: { from: number; to: number } | null | undefined =
          tr.getMeta(key);
        if (range === undefined) return prev.map(tr.mapping, tr.doc);
        if (range === null) return DecorationSet.empty;
        return DecorationSet.create(tr.doc, [
          Decoration.inline(range.from, range.to, {
            class: styles.pickerSelection,
          }),
        ]);
      },
    },
    props: {
      decorations: (state) => key.getState(state),
    },
  });
}
