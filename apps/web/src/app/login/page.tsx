import { redirect } from "next/navigation";

import { Button } from "@essenti/ui";

import { getSession } from "@/auth/session";

const ERRORS: Record<string, string> = {
  cancelled: "Login was cancelled.",
  expired: "Login expired. Please try again.",
  failed: "Something went wrong. Please try again.",
  not_allowed:
    "This workspace doesn't have access. Please contact the administrator.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/");

  const { error } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <main>
      <h1>side.dot</h1>
      {message && <p role="alert">{message}</p>}
      <form action="/api/auth/login">
        <Button type="submit" variant="primary">
          Log in with Linear
        </Button>
      </form>
    </main>
  );
}
