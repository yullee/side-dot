import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { getAuthorizeUrl, STATE_COOKIE } from "@/auth/linear";

export function GET() {
  const state = randomBytes(32).toString("base64url");

  const response = NextResponse.redirect(getAuthorizeUrl(state));
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // lax allows the cookie on the cross-site redirect back from Linear
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 60 * 10, // 10 minutes
  });
  return response;
}
