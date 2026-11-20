import { redirect } from "next/navigation";

import { Button } from "@essenti/ui";

import { toSafePath } from "@/auth/returnTo";
import { getSession } from "@/auth/session";

const ERRORS: Record<string, string> = {
  cancelled: "Login was cancelled.",
  expired: "Login expired. Please try again.",
  failed: "Something went wrong. Please try again.",
  not_allowed:
    "This workspace doesn't have access. Please contact the administrator.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, returnTo } = await searchParams;
  const path = toSafePath(returnTo);
  if (await getSession()) redirect(path);

  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <main>
      <h1>side.dot</h1>
      {message && <p role="alert">{message}</p>}
      <form action="/api/auth/login">
        {path !== "/" && <input type="hidden" name="returnTo" value={path} />}
        <Button type="submit" variant="primary">
          Log in with Linear
        </Button>
      </form>
    </main>
  );
}
