import { cookies } from "next/headers";
import type { ReactNode } from "react";

import type { Session } from "@/auth/session";
import { AppSidebar } from "@/components/AppSidebar/AppSidebar";
import { SIDEBAR_COLLAPSED_COOKIE } from "@/components/AppSidebar/cookie";

import styles from "./AppShell.module.css";

type Props = {
  session: Session;
  children: ReactNode;
};

export async function AppShell({ session, children }: Props) {
  const sidebarCollapsed =
    (await cookies()).get(SIDEBAR_COLLAPSED_COOKIE)?.value === "1";

  return (
    <div className={styles.root}>
      <AppSidebar session={session} defaultCollapsed={sidebarCollapsed} />
      <div className={styles.main}>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
