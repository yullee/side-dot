export function getWebOrigin(): string {
  const origin = process.env.WEB_ORIGIN;
  if (!origin) throw new Error("WEB_ORIGIN must be set");
  return origin;
}
