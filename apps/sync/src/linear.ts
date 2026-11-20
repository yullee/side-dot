import type { Issue } from "@side-dot/db";
import type { IssueStatus } from "@side-dot/shared";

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
  description: string | null;
  url: string;
  startedAt: string | null;
  completedAt: string | null;
  canceledAt: string | null;
  updatedAt: string;
  state: { type: string; name: string; color: string };
};

export type LinearIssue = Issue & { status: IssueStatus };

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

function toStatus(type: string): IssueStatus | null {
  if (type === "duplicate") return "canceled";
  return STATUSES.includes(type) ? (type as IssueStatus) : null;
}

function toIssue(node: IssueNode, status: IssueStatus): LinearIssue {
  return {
    id: node.id.toLowerCase(),
    identifier: node.identifier,
    title: node.title,
    description: node.description,
    url: node.url,
    status,
    state: node.state.name,
    stateColor: node.state.color,
    startedAt: toDate(node.startedAt),
    completedAt: toDate(node.completedAt),
    canceledAt: toDate(node.canceledAt),
    updatedAt: new Date(node.updatedAt),
  };
}

export async function fetchCommentCreate(
  accessToken: string,
  issueId: string,
  body: string,
): Promise<boolean> {
  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        query: `
          mutation CommentCreate($input: CommentCreateInput!) {
            commentCreate(input: $input) { success }
          }
        `,
        variables: { input: { issueId, body } },
      }),
    });
    if (!response.ok) {
      console.warn(`[linear] commentCreate status=${response.status}`);
      return false;
    }
    const result = (await response.json()) as {
      data?: { commentCreate: { success: boolean } };
      errors?: { message: string }[];
    };
    if (!result.data?.commentCreate.success) {
      console.warn(
        `[linear] commentCreate error=${result.errors?.[0]?.message}`,
      );
      return false;
    }
    return true;
  } catch {
    console.warn("[linear] commentCreate failed");
    return false;
  }
}

// Returns null when the request fails
export async function fetchIssues(
  accessToken: string,
  requested: string[],
): Promise<LinearIssue[] | null> {
  const ids = [...new Set(requested.map((id) => id.toLowerCase()))];
  if (ids.length === 0) return [];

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
              nodes {
                id identifier title description url
                startedAt completedAt canceledAt updatedAt
                state { type name color }
              }
            }
          }
        `,
        variables: { ids, first: ids.length },
      }),
    });
    if (!response.ok) {
      console.warn(`[linear] issues query status=${response.status}`);
      return null;
    }
    body = await response.json();
  } catch {
    console.warn("[linear] issues query failed");
    return null;
  }

  if (!body.data) {
    console.warn(`[linear] issues query error=${body.errors?.[0]?.message}`);
    return null;
  }

  const issues: LinearIssue[] = [];
  for (const node of body.data.issues.nodes) {
    const status = toStatus(node.state.type);
    if (status) issues.push(toIssue(node, status));
    else console.warn(`[linear] unknown state type=${node.state.type}`);
  }
  return issues;
}
