export function isAllowlisted(organizationId: string): boolean {
  const ids = (process.env.ALLOWED_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (ids.length === 0) return process.env.NODE_ENV !== "production";
  return ids.includes(organizationId);
}
