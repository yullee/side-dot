import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { upsertOrganization, upsertUserWithTokens } from "@side-dot/db";
import { isAllowlisted } from "@/auth/allowlist";
import { exchangeCode, fetchViewer, STATE_COOKIE } from "@/auth/linear";
import { signSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/auth/session";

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

function fail(error: "cancelled" | "expired" | "failed" | "not_allowed") {
  const response = redirectTo(`/login?error=${error}`);
  response.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");

  const oauthError = params.get("error");
  if (oauthError === "access_denied") return fail("cancelled");
  if (oauthError) {
    console.error(
      "[auth] linear error",
      oauthError,
      params.get("error_description"),
    );
    return fail("failed");
  }

  const expectedState = request.cookies.get(STATE_COOKIE)?.value;
  if (!isExpectedState(params.get("state"), expectedState)) {
    return fail("expired");
  }
  if (!code) return fail("failed");

  try {
    const tokens = await exchangeCode(code);
    const viewer = await fetchViewer(tokens.accessToken);
    if (!isAllowlisted(viewer.organization.id)) {
      console.info("[auth] organization not allowed", viewer.organization.id);
      return fail("not_allowed");
    }

    await upsertOrganization(viewer.organization);
    await upsertUserWithTokens(
      {
        id: viewer.id,
        organizationId: viewer.organization.id,
        name: viewer.name,
        displayName: viewer.displayName,
        avatarUrl: viewer.avatarUrl,
      },
      tokens,
    );

    const response = redirectTo("/");
    response.cookies.set(
      SESSION_COOKIE,
      await signSession({
        userId: viewer.id,
        organizationId: viewer.organization.id,
        organizationName: viewer.organization.name,
        name: viewer.name,
        avatarUrl: viewer.avatarUrl,
      }),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_MAX_AGE,
      },
    );
    response.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
    return response;
  } catch (err) {
    console.error("[auth] login failed", err);
    return fail("failed");
  }
}
