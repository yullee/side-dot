import Editor from "@/editor/Editor";
import styles from "./page.module.css";

export default function Home() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <h1>side.dot</h1>
        <Editor room="default" />
      </main>
    </div>
  );
}
