import type { IssueEntry, IssueLoadState } from "@side-dot/shared";

type Props = {
  ids: string[];
  entries: Record<string, IssueEntry>;
};

const LABELS: Record<Exclude<IssueLoadState, "ok">, string> = {
  loading: "Loading…",
  not_found: "Issue not found",
  error: "Couldn't load issue",
};

function describe(entry: IssueEntry | undefined): string {
  if (!entry) return LABELS.loading;
  if (entry.loadState === "ok") {
    return `${entry.identifier} · ${entry.status} · ${entry.title}`;
  }
  return LABELS[entry.loadState];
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
