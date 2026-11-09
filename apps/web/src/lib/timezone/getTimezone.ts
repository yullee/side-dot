import { cookies } from "next/headers";

import { TIMEZONE_COOKIE } from "./cookie";

export async function getTimezone(): Promise<string | undefined> {
  const timezone = (await cookies()).get(TIMEZONE_COOKIE)?.value;
  if (!timezone) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return timezone;
  } catch {
    return undefined;
  }
}
