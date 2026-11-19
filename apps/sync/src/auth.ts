import { jwtVerify } from "jose";

import { getDocumentOrganizationId } from "@side-dot/db";

export type SyncClaims = {
  userId: string;
  organizationId: string;
};

export type Access =
  | { ok: true; userId: string }
  | { ok: false; reason: "unauthorized" | "not_found" };

export function getSecret(): Uint8Array {
  const secret = process.env.SYNC_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SYNC_TOKEN_SECRET must be at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

// Only checks the token, not the database
export async function verifyToken(
  token: string | null,
  documentId: string,
): Promise<SyncClaims | null> {
  if (!token) return null;
  const secret = getSecret();

  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.organizationId !== "string" ||
      payload.documentId !== documentId
    ) {
      return null;
    }
    return { userId: payload.sub, organizationId: payload.organizationId };
  } catch {
    // Tampered, expired or malformed
    return null;
  }
}

// Checks the token, then that the document is still in the token's organization
export async function authorize(
  documentId: string,
  token: string | null,
): Promise<Access> {
  const claims = await verifyToken(token, documentId);
  if (!claims) return { ok: false, reason: "unauthorized" };

  const organizationId = await getDocumentOrganizationId(documentId);
  if (organizationId === null) return { ok: false, reason: "not_found" };
  if (organizationId !== claims.organizationId) {
    return { ok: false, reason: "unauthorized" };
  }
  return { ok: true, userId: claims.userId };
}
