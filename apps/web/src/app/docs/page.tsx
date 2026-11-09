import { cookies } from "next/headers";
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
import { TIMEZONE_COOKIE } from "@/lib/timezone/cookie";

import { createDocumentAction } from "../actions";
import styles from "./page.module.css";

function formatDate(date: Date, timezone: string | undefined): string {
  const options: Intl.DateTimeFormatOptions = { dateStyle: "medium" };
  try {
    return date.toLocaleDateString("en-US", { ...options, timeZone: timezone });
  } catch {
    return date.toLocaleDateString("en-US", options); // Unknown timezone
  }
}

export default async function DocumentsPage() {
  const session = await requireSession();
  const timezone = (await cookies()).get(TIMEZONE_COOKIE)?.value;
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
            <TableHeaderCell className={styles.owner}>Owner</TableHeaderCell>
            <TableHeaderCell className={styles.updated}>
              Updated
            </TableHeaderCell>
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
              <TableCell className={styles.updated}>
                {formatDate(document.updatedAt, timezone)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </AppPage>
  );
}
