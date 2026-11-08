"use client";

import { FileTextIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SidebarItem } from "@essenti/ui";

export function AppSidebarItems() {
  const pathname = usePathname();

  return (
    <SidebarItem
      as={Link}
      href="/"
      icon={<FileTextIcon size={18} weight="light" />}
      label="Documents"
      active={pathname === "/" || pathname.startsWith("/docs/")}
    />
  );
}
