// Linear OAuth: https://linear.app/developers/oauth-2-0-authentication

import type { IssueStatus } from "@side-dot/shared";

const SCOPE = "read,issues:create,comments:create";
export const STATE_COOKIE = "oauth_state";

function getConfig() {
  const clientId = process.env.LINEAR_CLIENT_ID;
  const clientSecret = process.env.LINEAR_CLIENT_SECRET;
  const appUrl = process.env.APP_URL;
  if (!clientId || !clientSecret || !appUrl) {
    throw new Error(
      "LINEAR_CLIENT_ID, LINEAR_CLIENT_SECRET and APP_URL must be set",
    );
  }
  return {
    clientId,
    clientSecret,
    redirectUri: `${appUrl}/api/auth/callback`,
  };
}

export function getAuthorizeUrl(state: string): string {
  const { clientId, redirectUri } = getConfig();
  const url = new URL("https://linear.app/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    state,
    prompt: "consent",
  }).toString();
  return url.toString();
}

export type LinearTokens = {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: Date | null;
  scope: string;
};

export async function exchangeCode(code: string): Promise<LinearTokens> {
  const { clientId, clientSecret, redirectUri } = getConfig();
  const response = await fetch("https://api.linear.app/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) {
    throw new Error(`token exchange failed: ${response.status}`);
  }

  const body = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope: string | string[];
  };

  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? null,
    accessTokenExpiresAt:
      body.expires_in === undefined
        ? null
        : new Date(Date.now() + body.expires_in * 1000),
    scope: Array.isArray(body.scope) ? body.scope.join(" ") : body.scope,
  };
}

export type Viewer = {
  id: string;
  name: string;
  displayName: string;
  avatarUrl: string | null;
  organization: { id: string; name: string; urlKey: string };
};

// Linear GraphQL: https://linear.app/developers/graphql
export async function fetchViewer(accessToken: string): Promise<Viewer> {
  const response = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      query: `
        query {
          viewer {
            id
            name
            displayName
            avatarUrl
            organization { id name urlKey }
          }
        }
      `,
    }),
  });
  if (!response.ok) {
    throw new Error(`viewer query failed: ${response.status}`);
  }

  const body = (await response.json()) as {
    data?: { viewer: Viewer };
    errors?: { message: string }[];
  };
  if (!body.data) {
    throw new Error(`viewer query failed: ${body.errors?.[0]?.message}`);
  }
  return body.data.viewer;
}

export type IssueSearchResult = {
  id: string;
  identifier: string;
  title: string;
  status: IssueStatus;
  stateColor: string;
};

type IssueNode = {
  id: string;
  identifier: string;
  title: string;
  state: { type: string; color: string };
};

const ISSUE_FIELDS = "id identifier title state { type color }";

const STATUSES: readonly string[] = [
  "backlog",
  "unstarted",
  "started",
  "completed",
  "canceled",
  "triage",
] satisfies IssueStatus[];

function toSearchResult(node: IssueNode): IssueSearchResult {
  const { type } = node.state;
  let status: IssueStatus = "backlog";
  if (type === "duplicate") status = "canceled";
  else if (STATUSES.includes(type)) status = type as IssueStatus;
  return {
    id: node.id,
    identifier: node.identifier,
    title: node.title,
    status,
    stateColor: node.state.color,
  };
}

async function queryLinear<T>(
  accessToken: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<{ data?: T; errors?: { message: string }[] }> {
  const response = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    throw new Error(`linear query failed: ${response.status}`);
  }
  return response.json();
}

export async function searchIssues(
  accessToken: string,
  term: string,
): Promise<IssueSearchResult[]> {
  const query = term
    ? `query ($term: String!) { result: searchIssues(term: $term, first: 20) { nodes { ${ISSUE_FIELDS} } } }`
    : `query { result: issues(first: 20, orderBy: updatedAt) { nodes { ${ISSUE_FIELDS} } } }`;
  const body = await queryLinear<{ result: { nodes: IssueNode[] } }>(
    accessToken,
    query,
    term ? { term } : {},
  );
  if (!body.data) {
    throw new Error(`issue search failed: ${body.errors?.[0]?.message}`);
  }
  return body.data.result.nodes.map(toSearchResult);
}

export async function fetchIssueByIdentifier(
  accessToken: string,
  identifier: string,
): Promise<IssueSearchResult[]> {
  const body = await queryLinear<{ issue: IssueNode | null }>(
    accessToken,
    `query ($id: String!) { issue(id: $id) { ${ISSUE_FIELDS} } }`,
    { id: identifier },
  );
  return body.data?.issue ? [toSearchResult(body.data.issue)] : [];
}
