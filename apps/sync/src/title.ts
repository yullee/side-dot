import * as Y from "yjs";

import { FRAGMENT_NAME, TITLE_NODE } from "@side-dot/shared";

const UNTITLED = "Untitled";
const MAX_LENGTH = 200;

export function extractTitle(doc: Y.Doc): string {
  const title = doc.getXmlFragment(FRAGMENT_NAME).get(0);
  if (!(title instanceof Y.XmlElement) || title.nodeName !== TITLE_NODE) {
    return UNTITLED;
  }

  const text = title
    .toArray()
    .map((child) => (child instanceof Y.XmlText ? child.toString() : ""))
    .join("");
  return text.trim().slice(0, MAX_LENGTH) || UNTITLED;
}
