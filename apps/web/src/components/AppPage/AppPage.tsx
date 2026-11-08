import type { ComponentProps, ReactNode } from "react";

import { AppHeader } from "@/components/AppHeader/AppHeader";

import styles from "./AppPage.module.css";

type Props = ComponentProps<typeof AppHeader> & {
  children?: ReactNode;
};

export function AppPage({ children, ...header }: Props) {
  return (
    <>
      <AppHeader {...header} />
      <main className={styles.body}>{children}</main>
    </>
  );
}
