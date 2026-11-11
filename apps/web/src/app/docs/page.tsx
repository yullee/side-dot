import Link from "next/link";

import {
  Avatar,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@essenti/ui";
import { getDocuments } from "@side-dot/db";

import { requireSession } from "@/auth/session";
import { AppPage } from "@/components/AppPage/AppPage";
import { formatDateTime, formatRelativeTime } from "@/lib/date/format";
import { getTimezone } from "@/lib/timezone/getTimezone";

import { createDocumentAction } from "../actions";
import styles from "./page.module.css";

export default async function DocumentsPage() {
  const session = await requireSession();
  const timezone = await getTimezone();
  const documents = await getDocuments(session.organizationId);

  return (
    <AppPage
      header={{
        title: "Documents",
        end: (
          <form action={createDocumentAction}>
            <Button type="submit" variant="primary" size="sm">
              New document
            </Button>
          </form>
        ),
      }}
    >
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Title</TableHeaderCell>
            <TableHeaderCell className={styles.issues}>Issues</TableHeaderCell>
            <TableHeaderCell className={styles.owner}>Owner</TableHeaderCell>
            <TableHeaderCell className={styles.edited}>Edited</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {documents.map((document) => (
            <TableRow key={document.id}>
              <TableCell className={styles.title}>
                <Link href={`/docs/${document.id}`} data-row-link>
                  {document.title}
                </Link>
              </TableCell>
              <TableCell className={styles.issues}>
                {document.issueIds.length}
              </TableCell>
              <TableCell className={styles.owner}>
                <span className={styles.ownerContent}>
                  <Avatar
                    name={document.ownerName}
                    src={document.ownerAvatarUrl}
                    size="sm"
                  />
                  {document.ownerName}
                </span>
              </TableCell>
              <TableCell
                className={styles.edited}
                title={formatDateTime(document.editedAt, timezone)}
              >
                {formatRelativeTime(document.editedAt, timezone)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </AppPage>
  );
}
