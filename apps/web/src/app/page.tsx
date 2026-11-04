import { createNewDocument } from "./actions";

export default function Home() {
  return (
    <main>
      <h1>side.dot</h1>
      <form action={createNewDocument}>
        <button type="submit">New document</button>
      </form>
    </main>
  );
}
