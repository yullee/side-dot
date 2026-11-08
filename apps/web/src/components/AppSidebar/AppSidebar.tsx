import Link from "next/link";
import { Button } from "@essenti/ui";
import type { Session } from "@/auth/session";

export function AppSidebar({ session }: { session: Session }) {
  return (
    <aside>
      <Link href="/">side.dot</Link>
      <div>
        <span>{session.name}</span>
        <p>{session.organizationName}</p>
        <form action="/api/auth/logout" method="post">
          <Button type="submit" variant="ghost" size="sm">
            Log out
          </Button>
        </form>
      </div>
    </aside>
  );
}
