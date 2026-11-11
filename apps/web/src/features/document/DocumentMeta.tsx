import { Avatar } from "@essenti/ui";
import type { DocumentSummary } from "@side-dot/db";

import { formatRelativeTime } from "@/lib/date/format";

import styles from "./DocumentMeta.module.css";

type Props = {
  document: DocumentSummary;
  timezone: string | undefined;
};

export function DocumentMeta({ document, timezone }: Props) {
  return (
    <div className={styles.root}>
      <span className={styles.owner}>
        <Avatar
          name={document.ownerName}
          src={document.ownerAvatarUrl}
          size="sm"
        />
        {document.ownerName}
      </span>
      <span>·</span>
      <span>Edited by {document.editorName}</span>
      <span>·</span>
      <span>{formatRelativeTime(document.editedAt, timezone)}</span>
    </div>
  );
}
