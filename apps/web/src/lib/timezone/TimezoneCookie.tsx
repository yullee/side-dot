"use client";

import { useEffect } from "react";

import { TIMEZONE_COOKIE, TIMEZONE_MAX_AGE } from "./cookie";

export function TimezoneCookie() {
  useEffect(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const cookie = `${TIMEZONE_COOKIE}=${timezone}`;
    if (!document.cookie.split("; ").includes(cookie)) {
      document.cookie = `${cookie}; path=/; max-age=${TIMEZONE_MAX_AGE}`;
    }
  }, []);

  return null;
}
