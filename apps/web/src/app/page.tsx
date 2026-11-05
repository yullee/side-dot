import Link from "next/link";
import { getDocuments } from "@side-dot/db";
import { requireSession } from "@/auth/session";
import { createNewDocument } from "./actions";

export default async function Home() {
  const session = await requireSession();
  const documents = await getDocuments(session.organizationId);

  return (
    <main>
      <h1>side.dot</h1>
      <form action={createNewDocument}>
        <button type="submit">New document</button>
      </form>
      <ul>
        {documents.map((document) => (
          <li key={document.id}>
            <Link href={`/docs/${document.id}`}>{document.title}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
