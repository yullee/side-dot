import { Schema } from "prosemirror-model";
import { schema as basicSchema } from "prosemirror-schema-basic";
import { TITLE_NODE } from "@side-dot/shared";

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
  marks: basicSchema.spec.marks,
});
