import * as Y from "yjs";
import { prosemirrorJSONToYDoc } from "y-prosemirror";
import { FRAGMENT_NAME, schema } from "./schema";

const INITIAL_CONTENT = {
  type: "doc",
  content: [{ type: "heading", attrs: { level: 1 } }, { type: "paragraph" }],
};

export function createInitialState(): Uint8Array {
  const ydoc = prosemirrorJSONToYDoc(schema, INITIAL_CONTENT, FRAGMENT_NAME);
  return Y.encodeStateAsUpdate(ydoc);
}
