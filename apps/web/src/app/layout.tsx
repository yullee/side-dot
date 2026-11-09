import type { Metadata } from "next";

import { getSession } from "@/auth/session";
import { AppShell } from "@/components/AppShell/AppShell";
import { TimezoneCookie } from "@/lib/timezone/TimezoneCookie";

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

  return (
    <html lang="en">
      <body>
        <TimezoneCookie />
        {session ? <AppShell session={session}>{children}</AppShell> : children}
      </body>
    </html>
  );
}
