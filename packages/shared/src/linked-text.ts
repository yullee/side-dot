import * as Y from "yjs";

import { ISSUE_LINK_MARK, UUID } from "./index.ts";

const ISSUE_ID_ATTR = "issueId";

function isIssueLink(attribute: string): boolean {
  return (
    attribute === ISSUE_LINK_MARK ||
    attribute.startsWith(`${ISSUE_LINK_MARK}--`)
  );
}

function findIssueIds(
  attributes: object | undefined,
  only: string | undefined,
): Set<string> {
  const ids = new Set<string>();
  for (const [name, value] of Object.entries(attributes ?? {})) {
    const id = isIssueLink(name) ? value?.[ISSUE_ID_ATTR] : undefined;
    if (typeof id !== "string" || !UUID.test(id)) continue;
    const normalized = id.toLowerCase();
    if (only === undefined || normalized === only) ids.add(normalized);
  }
  return ids;
}

// Returns the text linked to each issue, with separate ranges joined by "\n".
// Pass issueId to collect only that issue.
export function extractLinkedText(
  fragment: Y.XmlFragment,
  issueId?: string,
): Map<string, string> {
  const ranges = new Map<string, string[]>();
  const visit = (parent: Y.XmlFragment | Y.XmlElement) => {
    for (const child of parent.toArray()) {
      if (child instanceof Y.XmlText) {
        let open = new Set<string>();
        for (const op of child.toDelta() as {
          insert?: unknown;
          attributes?: object;
        }[]) {
          const text = op.insert;
          if (typeof text !== "string") {
            open = new Set();
            continue;
          }
          const ids = findIssueIds(op.attributes, issueId);
          for (const id of ids) {
            let list = ranges.get(id);
            if (!list) ranges.set(id, (list = []));
            if (open.has(id)) list[list.length - 1] += text;
            else list.push(text);
          }
          open = ids;
        }
      } else if (child instanceof Y.XmlElement) {
        visit(child);
      }
    }
  };
  visit(fragment);
  return new Map([...ranges].map(([id, list]) => [id, list.join("\n")]));
}
