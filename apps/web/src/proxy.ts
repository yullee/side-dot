import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/auth/session";

// Optimistic check: only whether the cookie exists, no database lookup
export function proxy(request: NextRequest) {
  if (
    request.nextUrl.pathname === "/login" ||
    request.cookies.has(SESSION_COOKIE)
  ) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // All paths except the auth routes and static files
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
