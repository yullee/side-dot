import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import {
  deleteExpiredSessions,
  deleteSession,
  getSessionByToken,
  insertSession,
} from "@side-dot/db";
import { isAllowlisted } from "@side-dot/shared/allowlist";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, in seconds

export type Session = {
  userId: string;
  organizationId: string;
  organizationName: string;
  name: string;
  displayName: string;
  avatarUrl: string | null;
};

export async function createSession(userId: string): Promise<string> {
  await deleteExpiredSessions();

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE * 1000);
  await insertSession(token, userId, expiresAt);
  return token;
}

export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const record = await getSessionByToken(token);
  if (!record) return null;
  if (record.expiresAt <= new Date()) {
    await deleteSession(token);
    return null;
  }
  if (!isAllowlisted(record.organizationId)) return null;

  return {
    userId: record.userId,
    organizationId: record.organizationId,
    organizationName: record.organizationName,
    name: record.name,
    displayName: record.displayName,
    avatarUrl: record.avatarUrl,
  };
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
