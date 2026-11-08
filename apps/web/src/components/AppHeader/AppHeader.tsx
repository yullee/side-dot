import type { ReactNode } from "react";

import { Header } from "@essenti/ui";

import styles from "./AppHeader.module.css";

type Props = {
  title: string;
  end?: ReactNode;
};

export function AppHeader({ title, end }: Props) {
  return <Header start={<h1 className={styles.title}>{title}</h1>} end={end} />;
}
