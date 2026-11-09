import { cookies } from "next/headers";

import { requireSession } from "@/auth/session";
import { AppPage } from "@/components/AppPage/AppPage";
import { getGreeting } from "@/features/home/greeting";
import { TIMEZONE_COOKIE } from "@/lib/timezone/cookie";

import styles from "./page.module.css";

export default async function HomePage() {
  const session = await requireSession();
  const timezone = (await cookies()).get(TIMEZONE_COOKIE)?.value;
  const greeting = getGreeting(session.name, timezone);

  return (
    <AppPage>
      <div className={styles.root}>
        <h1 className={styles.greeting}>{greeting.text}</h1>
      </div>
    </AppPage>
  );
}
