import type { ReactNode } from "react";

import { AppHeader } from "@/components/AppHeader/AppHeader";

import styles from "./AppPage.module.css";

type Props = {
  title: string;
  end?: ReactNode;
  children: ReactNode;
};

export function AppPage({ title, end, children }: Props) {
  return (
    <>
      <AppHeader title={title} end={end} />
      <main className={styles.body}>{children}</main>
    </>
  );
}
