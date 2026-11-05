import { NextResponse, type NextRequest } from "next/server";
import { decodeSession, SESSION_COOKIE } from "@/auth/session";

// Optimistic check: only checks the cookie signature, no database lookup
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await decodeSession(
    request.cookies.get(SESSION_COOKIE)?.value,
  );

  if (pathname === "/login") {
    return session
      ? NextResponse.redirect(new URL("/", request.url))
      : NextResponse.next();
  }
  if (!session) {
    const response = NextResponse.redirect(new URL("/login", request.url));
    if (request.cookies.has(SESSION_COOKIE)) {
      response.cookies.delete(SESSION_COOKIE);
    }
    return response;
  }
  return NextResponse.next();
}

export const config = {
  // All paths except the auth routes and static files
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
