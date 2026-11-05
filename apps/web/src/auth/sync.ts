import { SignJWT } from "jose";

const SYNC_TOKEN_MAX_AGE = 60 * 5; // 5 minutes, in seconds

function getSecret(): Uint8Array {
  const secret = process.env.SYNC_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SYNC_TOKEN_SECRET must be at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function createToken(claims: {
  userId: string;
  organizationId: string;
  documentId: string;
}): Promise<string> {
  return new SignJWT({
    documentId: claims.documentId,
    organizationId: claims.organizationId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(`${SYNC_TOKEN_MAX_AGE}s`)
    .sign(getSecret());
}
