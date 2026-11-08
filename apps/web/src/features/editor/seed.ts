import { prosemirrorJSONToYDoc } from "y-prosemirror";
import * as Y from "yjs";

import { TITLE_NODE } from "@side-dot/shared";

import { FRAGMENT_NAME, schema } from "./schema";

const INITIAL_CONTENT = {
  type: "doc",
  content: [{ type: TITLE_NODE }, { type: "paragraph" }],
};

export function createInitialState(): Uint8Array {
  const ydoc = prosemirrorJSONToYDoc(schema, INITIAL_CONTENT, FRAGMENT_NAME);
  return Y.encodeStateAsUpdate(ydoc);
}
