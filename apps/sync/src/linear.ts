import type { IssueEntry, IssueStatus } from "@side-dot/shared";

const GRAPHQL_URL = "https://api.linear.app/graphql";

const STATUSES: readonly string[] = [
  "backlog",
  "unstarted",
  "started",
  "completed",
  "canceled",
  "triage",
] satisfies IssueStatus[];

type IssueNode = {
  id: string;
  identifier: string;
  title: string;
  url: string;
  state: { type: string };
};

function toStatus(type: string): IssueStatus | null {
  if (type === "duplicate") return "canceled";
  return STATUSES.includes(type) ? (type as IssueStatus) : null;
}

function toEntry(node: IssueNode): IssueEntry {
  const status = toStatus(node.state.type);
  if (!status) return { loadState: "error" };
  return {
    loadState: "ok",
    identifier: node.identifier,
    title: node.title,
    status,
    url: node.url,
  };
}

export async function fetchIssues(
  accessToken: string,
  requested: string[],
): Promise<Map<string, IssueEntry>> {
  const ids = [...new Set(requested.map((id) => id.toLowerCase()))];
  const entries = new Map<string, IssueEntry>();
  if (ids.length === 0) return entries;

  const error = () => {
    for (const id of ids) entries.set(id, { loadState: "error" });
    return entries;
  };

  let body: {
    data?: { issues: { nodes: IssueNode[] } };
    errors?: { message: string }[];
  };
  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        query: `
          query Issues($ids: [ID!]!, $first: Int!) {
            issues(filter: { id: { in: $ids } }, first: $first) {
              nodes { id identifier title url state { type } }
            }
          }
        `,
        variables: { ids, first: ids.length },
      }),
    });
    if (!response.ok) {
      console.warn(`[linear] issues query status=${response.status}`);
      return error();
    }
    body = await response.json();
  } catch {
    console.warn("[linear] issues query failed");
    return error();
  }

  if (!body.data) {
    console.warn(`[linear] issues query error=${body.errors?.[0]?.message}`);
    return error();
  }

  for (const node of body.data.issues.nodes) {
    entries.set(node.id.toLowerCase(), toEntry(node));
  }
  for (const id of ids) {
    if (!entries.has(id)) entries.set(id, { loadState: "not_found" });
  }
  return entries;
}
