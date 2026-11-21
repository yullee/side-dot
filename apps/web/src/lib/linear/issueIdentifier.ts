const IDENTIFIER = /^[a-z][a-z0-9]{0,9}-\d+$/i;
const ISSUE_URL = /linear\.app\/[^/\s]+\/issue\/([a-z][a-z0-9]{0,9}-\d+)/i;

export function parseIssueIdentifier(value: string): string | null {
  const text = value.trim();
  const match = ISSUE_URL.exec(text);
  if (match) return match[1].toUpperCase();
  return IDENTIFIER.test(text) ? text.toUpperCase() : null;
}
