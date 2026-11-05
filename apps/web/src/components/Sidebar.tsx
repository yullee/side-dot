import Link from "next/link";
import type { Session } from "@/auth/session";

export function Sidebar({ session }: { session: Session }) {
  return (
    <aside>
      <Link href="/">side.dot</Link>
      <div>
        <span>{session.name}</span>
        <p>{session.organizationName}</p>
        <form action="/api/auth/logout" method="post">
          <button type="submit">Log out</button>
        </form>
      </div>
    </aside>
  );
}
