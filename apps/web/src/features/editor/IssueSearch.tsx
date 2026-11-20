"use client";

import { useRef, useState, type Ref } from "react";

export type IssueResult = { id: string; identifier: string; title: string };

type Props = {
  canSelect: boolean;
  onSelect: (issue: IssueResult) => void;
  inputRef?: Ref<HTMLInputElement>;
};

const DEBOUNCE_MS = 250;

export default function IssueSearch({ canSelect, onSelect, inputRef }: Props) {
  const [query, setQuery] = useState("");
  const [issues, setIssues] = useState<IssueResult[] | null>(null);
  const [error, setError] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);

  const search = (q: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const request = ++latest.current;
      try {
        const response = await fetch(
          `/api/linear/issues?q=${encodeURIComponent(q.trim())}`,
        );
        if (!response.ok) throw new Error();
        const body = (await response.json()) as { issues: IssueResult[] };
        if (request !== latest.current) return;
        setIssues(body.issues);
        setError(false);
      } catch {
        if (request === latest.current) setError(true);
      }
    }, DEBOUNCE_MS);
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="search"
        placeholder="Search Linear issues"
        value={query}
        onFocus={() => issues === null && search(query)}
        onChange={(event) => {
          setQuery(event.target.value);
          search(event.target.value);
        }}
      />
      {error && <p>Couldn&apos;t load issues</p>}
      {issues && issues.length === 0 && <p>No issues found</p>}
      {issues && issues.length > 0 && !canSelect && (
        <p>Select text in the document to link an issue</p>
      )}
      {issues && issues.length > 0 && (
        <ul>
          {issues.map((issue) => (
            <li key={issue.id}>
              <button
                type="button"
                disabled={!canSelect}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onSelect(issue)}
              >
                {issue.identifier} {issue.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
