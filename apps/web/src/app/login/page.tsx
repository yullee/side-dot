import { redirect } from "next/navigation";

import { toSafePath } from "@/auth/returnTo";
import { getSession } from "@/auth/session";
import LoginScreen, { isLoginError } from "@/features/login/LoginScreen";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, returnTo } = await searchParams;
  const path = toSafePath(returnTo);
  if (await getSession()) redirect(path);

  return (
    <LoginScreen error={isLoginError(error) ? error : null} returnTo={path} />
  );
}
