import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { getAuthorizeUrl, STATE_COOKIE } from "@/auth/linear";
import { RETURN_TO_COOKIE, toSafePath } from "@/auth/returnTo";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // lax allows the cookie on the cross-site redirect back from Linear
  sameSite: "lax",
  path: "/api/auth",
  maxAge: 60 * 10, // 10 minutes
} as const;

export function GET(request: NextRequest) {
  const state = randomBytes(32).toString("base64url");
  const returnTo = toSafePath(request.nextUrl.searchParams.get("returnTo"));

  const response = NextResponse.redirect(getAuthorizeUrl(state));
  response.cookies.set(STATE_COOKIE, state, COOKIE_OPTIONS);
  response.cookies.set(RETURN_TO_COOKIE, returnTo, COOKIE_OPTIONS);
  return response;
}
