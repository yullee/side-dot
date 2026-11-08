import { Schema } from "prosemirror-model";
import { schema as basicSchema } from "prosemirror-schema-basic";

import { ISSUE_LINK_MARK, TITLE_NODE, UUID } from "@side-dot/shared";

export { FRAGMENT_NAME } from "@side-dot/shared";

export const schema = new Schema({
  nodes: basicSchema.spec.nodes
    .update("doc", { content: `${TITLE_NODE} block*` })
    .addToStart(TITLE_NODE, {
      content: "text*",
      marks: "",
      defining: true,
      parseDOM: [{ tag: "h1[data-title]", priority: 60 }],
      toDOM: () => ["h1", { "data-title": "" }, 0],
    }),
  marks: basicSchema.spec.marks.addToEnd(ISSUE_LINK_MARK, {
    attrs: { issueId: {} },
    excludes: "",
    inclusive: false,
    parseDOM: [
      {
        tag: "span[data-issue-id]",
        getAttrs: (dom) => {
          const id = dom.getAttribute("data-issue-id");
          return id && UUID.test(id) ? { issueId: id.toLowerCase() } : false;
        },
      },
    ],
    toDOM: (mark) => ["span", { "data-issue-id": mark.attrs.issueId }, 0],
  }),
});
