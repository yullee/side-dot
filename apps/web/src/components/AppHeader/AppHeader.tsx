import Link from "next/link";
import type { ReactNode } from "react";

import { Breadcrumb, BreadcrumbItem, Header } from "@essenti/ui";

import styles from "./AppHeader.module.css";

type Props = {
  title: string;
  parent?: { label: string; href: string };
  end?: ReactNode;
};

export function AppHeader({ title, parent, end }: Props) {
  return (
    <Header
      start={
        <Breadcrumb>
          {parent && (
            <BreadcrumbItem>
              <Link href={parent.href}>{parent.label}</Link>
            </BreadcrumbItem>
          )}
          <BreadcrumbItem current>
            <h1 className={styles.title}>{title}</h1>
          </BreadcrumbItem>
        </Breadcrumb>
      }
      end={end}
    />
  );
}
