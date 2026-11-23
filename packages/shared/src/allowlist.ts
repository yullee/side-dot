function readAllowlisted(): string[] {
  return (process.env.ALLOWED_ORG_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export function assertAllowlisted() {
  if (process.env.NODE_ENV === "production" && readAllowlisted().length === 0) {
    throw new Error("ALLOWED_ORG_IDS must be set in production");
  }
}

// An empty list allows every workspace outside production
export function isAllowlisted(organizationId: string): boolean {
  const ids = readAllowlisted();
  if (ids.length === 0) return process.env.NODE_ENV !== "production";
  return ids.includes(organizationId);
}
