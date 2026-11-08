"use client";

import { FileIcon, HouseSimpleIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SidebarItem } from "@essenti/ui";

export function AppSidebarItems() {
  const pathname = usePathname();

  return (
    <>
      <SidebarItem
        as={Link}
        href="/"
        icon={<HouseSimpleIcon size={18} weight="light" />}
        label="Home"
        active={pathname === "/"}
      />
      <SidebarItem
        as={Link}
        href="/docs"
        icon={<FileIcon size={18} weight="light" />}
        label="Documents"
        active={pathname === "/docs" || pathname.startsWith("/docs/")}
      />
    </>
  );
}
