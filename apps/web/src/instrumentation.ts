import { assertAllowlisted } from "@side-dot/shared/allowlist";

export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    assertAllowlisted();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
