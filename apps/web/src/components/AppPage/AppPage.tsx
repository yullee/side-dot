import type { ComponentProps, ReactNode } from "react";

import { AppHeader } from "@/components/AppHeader/AppHeader";

import styles from "./AppPage.module.css";

type Props = {
  /** Leave out for a page without the header. */
  header?: ComponentProps<typeof AppHeader>;
  children?: ReactNode;
};

export function AppPage({ header, children }: Props) {
  return (
    <>
      {header && <AppHeader {...header} />}
      <main className={styles.body}>
        <div className={styles.content}>{children}</div>
      </main>
    </>
  );
}
