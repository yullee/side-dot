import Link from "next/link";

import { Button } from "@essenti/ui";
import { getDocuments } from "@side-dot/db";

import { requireSession } from "@/auth/session";
import { AppPage } from "@/components/AppPage/AppPage";

import { createDocumentAction } from "../actions";

export default async function DocumentsPage() {
  const session = await requireSession();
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
      <ul>
        {documents.map((document) => (
          <li key={document.id}>
            <Link href={`/docs/${document.id}`}>{document.title}</Link>
          </li>
        ))}
      </ul>
    </AppPage>
  );
}
