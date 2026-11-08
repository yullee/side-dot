import type { Metadata } from "next";
import { getSession } from "@/auth/session";
import { AppSidebar } from "@/components/AppSidebar/AppSidebar";
import "@essenti/ui/font.css";
import "@essenti/ui/tokens.css";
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
        {session && <AppSidebar session={session} />}
        {children}
      </body>
    </html>
  );
}
