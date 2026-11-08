import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

import { TITLE_NODE } from "@side-dot/shared";

export function titlePlaceholder() {
  return new Plugin({
    props: {
      decorations(state) {
        const title = state.doc.firstChild;
        if (
          !title ||
          title.type.name !== TITLE_NODE ||
          title.content.size > 0
        ) {
          return null;
        }
        return DecorationSet.create(state.doc, [
          Decoration.node(0, title.nodeSize, {
            "data-placeholder": "Untitled",
          }),
        ]);
      },
    },
  });
}
