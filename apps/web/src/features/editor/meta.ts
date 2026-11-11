import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

import { TITLE_NODE } from "@side-dot/shared";

// Shows element right after the title
export function titleMeta(element: HTMLElement) {
  return new Plugin({
    props: {
      decorations(state) {
        const title = state.doc.firstChild;
        if (!title || title.type.name !== TITLE_NODE) return null;
        return DecorationSet.create(state.doc, [
          Decoration.widget(title.nodeSize, element, {
            key: "meta",
            side: -1,
            ignoreSelection: true,
            stopEvent: () => true,
          }),
        ]);
      },
    },
  });
}
