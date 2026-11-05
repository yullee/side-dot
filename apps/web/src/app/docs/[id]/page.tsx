import { notFound } from "next/navigation";
import { getDocument } from "@side-dot/db";
import { requireSession } from "@/auth/session";
import Editor from "@/editor/Editor";
import styles from "./page.module.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  if (!UUID.test(id)) notFound();

  const document = await getDocument(id, session.organizationId);
  if (!document) notFound();

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <header>{document.title}</header>
        <Editor room={id} />
      </main>
    </div>
  );
}
