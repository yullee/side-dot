import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, in seconds

export type Session = {
  userId: string;
  organizationId: string;
  organizationName: string;
  name: string;
  avatarUrl: string | null;
};

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

// A signed JWT, not encrypted: never put secrets
export async function encodeSession(session: Session): Promise<string> {
  return new SignJWT(session)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getSecret());
}

export async function decodeSession(
  value: string | undefined,
): Promise<Session | null> {
  if (!value) return null;
  // Check AUTH_SECRET before the try
  const secret = getSecret();

  try {
    const { payload } = await jwtVerify<Session>(value, secret, {
      algorithms: ["HS256"],
    });
    return {
      userId: payload.userId,
      organizationId: payload.organizationId,
      organizationName: payload.organizationName,
      name: payload.name,
      avatarUrl: payload.avatarUrl,
    };
  } catch {
    // Tampered, expired or malformed
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return decodeSession(store.get(SESSION_COOKIE)?.value);
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
