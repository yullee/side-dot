"use client";

import { SidebarSimpleIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";

import { Avatar, Button, Sidebar } from "@essenti/ui";

import type { Session } from "@/auth/session";

import styles from "./AppSidebar.module.css";
import { AppSidebarItems } from "./AppSidebarItems";
import { SIDEBAR_COLLAPSED_COOKIE, SIDEBAR_COLLAPSED_MAX_AGE } from "./cookie";

type Props = {
  session: Session;
  defaultCollapsed: boolean;
};

export function AppSidebar({ session, defaultCollapsed }: Props) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  function toggleCollapsed() {
    const nextCollapsed = !collapsed;
    setCollapsed(nextCollapsed);
    document.cookie = `${SIDEBAR_COLLAPSED_COOKIE}=${nextCollapsed ? 1 : 0}; path=/; max-age=${SIDEBAR_COLLAPSED_MAX_AGE}`;
  }

  return (
    <Sidebar
      collapsed={collapsed}
      header={
        <div className={styles.brand}>
          {!collapsed && (
            <Link href="/" className={styles.logo}>
              side.dot
            </Link>
          )}
          <Button
            variant="ghost"
            size="sm"
            className={styles.toggle}
            title={toggleLabel}
            onClick={toggleCollapsed}
          >
            <SidebarSimpleIcon size={18} weight="light" />
          </Button>
        </div>
      }
      footer={
        <div className={styles.account}>
          <Avatar name={session.name} src={session.avatarUrl} size="sm" />
          {!collapsed && (
            <>
              <div className={styles.accountText}>
                <span className={styles.name}>{session.name}</span>
                <span className={styles.organization}>
                  {session.organizationName}
                </span>
              </div>
              <form action="/api/auth/logout" method="post">
                <Button type="submit" variant="ghost" size="sm">
                  Log out
                </Button>
              </form>
            </>
          )}
        </div>
      }
    >
      <AppSidebarItems />
    </Sidebar>
  );
}
