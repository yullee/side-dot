import { requireSession } from "@/auth/session";
import { AppPage } from "@/components/AppPage/AppPage";

export default async function HomePage() {
  await requireSession();

  return <AppPage title="Home" />;
}
