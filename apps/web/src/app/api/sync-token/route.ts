import { NextResponse, type NextRequest } from "next/server";

import { getDocument } from "@side-dot/db";
import { UUID } from "@side-dot/shared";

import { getSession } from "@/auth/session";
import { createToken } from "@/auth/sync";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const documentId = request.nextUrl.searchParams.get("doc");
  const document =
    documentId && UUID.test(documentId)
      ? await getDocument(documentId, session.organizationId)
      : null;
  if (!document) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const token = await createToken({
    userId: session.userId,
    organizationId: session.organizationId,
    documentId: document.id,
  });
  return NextResponse.json(
    { token },
    { headers: { "Cache-Control": "no-store" } },
  );
}
