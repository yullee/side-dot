export const RETURN_TO_COOKIE = "oauth_return_to";

const BASE = "http://localhost";

export function toSafePath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  const url = new URL(value, BASE);
  if (url.origin !== BASE) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
