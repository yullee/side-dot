import type { IssueEntry, IssueLoadState } from "@side-dot/shared";

type Props = {
  ids: string[];
  issues: Record<string, IssueEntry>;
};

const LABELS: Record<Exclude<IssueLoadState, "ok">, string> = {
  loading: "Loading…",
  not_found: "Issue not found",
  error: "Couldn't load issue",
};

function describe(issue: IssueEntry | undefined): string {
  if (!issue) return LABELS.loading;
  if (issue.loadState === "ok") {
    return `${issue.identifier} · ${issue.status} · ${issue.title}`;
  }
  return LABELS[issue.loadState];
}

export default function LinkedIssues({ ids, issues }: Props) {
  if (ids.length === 0) return null;
  return (
    <section>
      <h2>Linked issues</h2>
      <ul>
        {ids.map((id) => (
          <li key={id}>{describe(issues[id])}</li>
        ))}
      </ul>
    </section>
  );
}
