import { assertAllowlisted } from "@side-dot/shared/allowlist";

try {
  assertAllowlisted();
} catch (err) {
  console.error(err);
  process.exit(1);
}
