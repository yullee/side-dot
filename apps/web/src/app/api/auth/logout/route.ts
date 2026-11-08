import { NextResponse, type NextRequest } from "next/server";

import { deleteSession } from "@side-dot/db";

import { SESSION_COOKIE } from "@/auth/session";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(token);

  // 303 redirects with GET
  const response = NextResponse.redirect(
    new URL("/login", process.env.APP_URL),
    303,
  );
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
