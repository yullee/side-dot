import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { upsertOrganization } from "@side-dot/db";
import { upsertUser } from "@side-dot/db/tokens";
import { isAllowlisted } from "@side-dot/shared/allowlist";

import { exchangeCode, fetchViewer, STATE_COOKIE } from "@/auth/linear";
import { RETURN_TO_COOKIE, toSafePath } from "@/auth/returnTo";
import { createSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/auth/session";
import type { LoginError } from "@/features/login/LoginScreen";

function redirectTo(path: string) {
  return NextResponse.redirect(new URL(path, process.env.APP_URL));
}

function isExpectedState(
  received: string | null,
  expected: string | undefined,
) {
  if (!received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function fail(request: NextRequest, error: LoginError) {
  const params = new URLSearchParams({ error });
  const returnTo = toSafePath(request.cookies.get(RETURN_TO_COOKIE)?.value);
  if (returnTo !== "/") params.set("returnTo", returnTo);
  const response = redirectTo(`/login?${params}`);
  response.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
  response.cookies.delete({ name: RETURN_TO_COOKIE, path: "/api/auth" });
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");

  const oauthError = params.get("error");
  if (oauthError === "access_denied") return fail(request, "canceled");
  if (oauthError) {
    console.error(
      "[auth] linear error",
      oauthError,
      params.get("error_description"),
    );
    return fail(request, "failed");
  }

  const expectedState = request.cookies.get(STATE_COOKIE)?.value;
  if (!isExpectedState(params.get("state"), expectedState)) {
    return fail(request, "failed");
  }
  if (!code) return fail(request, "failed");

  try {
    const tokens = await exchangeCode(code);
    const viewer = await fetchViewer(tokens.accessToken);
    if (!isAllowlisted(viewer.organization.id)) {
      console.info("[auth] organization not allowed", viewer.organization.id);
      return fail(request, "not_allowed");
    }

    await upsertOrganization(viewer.organization);
    await upsertUser(
      {
        id: viewer.id,
        organizationId: viewer.organization.id,
        name: viewer.name,
        displayName: viewer.displayName,
        avatarUrl: viewer.avatarUrl,
      },
      tokens,
    );

    const returnTo = toSafePath(request.cookies.get(RETURN_TO_COOKIE)?.value);
    const response = redirectTo(returnTo);
    response.cookies.set(SESSION_COOKIE, await createSession(viewer.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    response.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
    response.cookies.delete({ name: RETURN_TO_COOKIE, path: "/api/auth" });
    return response;
  } catch (err) {
    console.error("[auth] login failed", err);
    return fail(request, "failed");
  }
}
