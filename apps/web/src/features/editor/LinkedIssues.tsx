import type { IssueLoadState } from "@side-dot/shared";

type Props = {
  ids: string[];
  entries: Record<string, unknown>;
};

const LABELS: Record<Exclude<IssueLoadState, "ok">, string> = {
  loading: "Loading…",
  not_found: "Issue not found",
  error: "Couldn't load issue",
};

function describe(value: unknown): string {
  const entry = (typeof value === "object" && value !== null ? value : {}) as {
    loadState?: unknown;
    identifier?: unknown;
    title?: unknown;
    status?: unknown;
  };
  if (
    entry.loadState === "ok" &&
    typeof entry.identifier === "string" &&
    typeof entry.title === "string" &&
    typeof entry.status === "string"
  ) {
    return `${entry.identifier} · ${entry.status} · ${entry.title}`;
  }
  if (entry.loadState === "not_found" || entry.loadState === "error") {
    return LABELS[entry.loadState];
  }
  return LABELS.loading;
}

export default function LinkedIssues({ ids, entries }: Props) {
  if (ids.length === 0) return null;
  return (
    <section>
      <h2>Linked issues</h2>
      <ul>
        {ids.map((id) => (
          <li key={id}>{describe(entries[id])}</li>
        ))}
      </ul>
    </section>
  );
}
