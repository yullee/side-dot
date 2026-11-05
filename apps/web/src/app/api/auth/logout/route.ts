import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/auth/session";

export function POST() {
  // 303 redirects with GET
  const response = NextResponse.redirect(
    new URL("/login", process.env.APP_URL),
    303,
  );
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
