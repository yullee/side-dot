import { notFound } from "next/navigation";
import Editor from "@/editor/Editor";
import styles from "./page.module.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <h1>side.dot</h1>
        <Editor room={id} />
      </main>
    </div>
  );
}
