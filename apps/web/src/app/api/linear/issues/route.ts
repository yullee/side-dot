import { NextResponse, type NextRequest } from "next/server";

import { getValidAccessToken } from "@side-dot/db/tokens";

import { searchIssues } from "@/auth/linear";
import { getSession } from "@/auth/session";

const MAX_QUERY_LENGTH = 200;

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length > MAX_QUERY_LENGTH) {
    return NextResponse.json({ error: "invalid query" }, { status: 400 });
  }

  const token = await getValidAccessToken(session.userId);
  if (!token.ok) {
    return NextResponse.json({ error: "linear unavailable" }, { status: 502 });
  }

  try {
    const issues = await searchIssues(token.token, q);
    return NextResponse.json(
      { issues },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[linear] issue search failed", err);
    return NextResponse.json({ error: "linear unavailable" }, { status: 502 });
  }
}
