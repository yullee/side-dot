import type { Metadata } from "next";
import { cookies } from "next/headers";

import { getSession } from "@/auth/session";
import { AppSidebar } from "@/components/AppSidebar/AppSidebar";
import { SIDEBAR_COLLAPSED_COOKIE } from "@/components/AppSidebar/cookie";

import "@essenti/ui/font.css";
import "@essenti/ui/styles.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "side.dot",
    template: "%s · side.dot",
  },
  description: "Shared thinking, connected to Linear.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();
  const sidebarCollapsed =
    (await cookies()).get(SIDEBAR_COLLAPSED_COOKIE)?.value === "1";

  return (
    <html lang="en">
      <body>
        {session && (
          <AppSidebar session={session} defaultCollapsed={sidebarCollapsed} />
        )}
        {children}
      </body>
    </html>
  );
}
