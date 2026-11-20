import { AppLogo } from "@/components/AppLogo/AppLogo";

import LoginButton from "./LoginButton";
import styles from "./LoginScreen.module.css";

export type LoginError = "canceled" | "failed" | "not_allowed";

type Props = {
  error: LoginError | null;
  returnTo: string;
};

const ERRORS: Record<LoginError, { title: string; body: string }> = {
  canceled: {
    title: "Linear login was canceled",
    body: "Nothing was shared with side.dot. Try again when you’re ready.",
  },
  failed: {
    title: "Couldn’t log you in",
    body: "Something went wrong while connecting to Linear. Try again in a moment.",
  },
  not_allowed: {
    title: "side.dot is in private preview",
    body: "Your Linear workspace isn’t on the preview list yet.",
  },
};

export function isLoginError(value: unknown): value is LoginError {
  return typeof value === "string" && value in ERRORS;
}

export default function LoginScreen({ error, returnTo }: Props) {
  const message = error ? ERRORS[error] : null;

  return (
    <div className={styles.root}>
      <main className={styles.panel}>
        <div className={styles.content}>
          <div className={styles.header}>
            <AppLogo size={40} />
            <div className={styles.heading}>
              <h1 className={styles.title}>
                {message?.title ?? "Log in to side.dot"}
              </h1>
              {message && <p className={styles.body}>{message.body}</p>}
            </div>
          </div>
          {error !== "not_allowed" && (
            <LoginButton returnTo={returnTo}>
              {error ? "Try again" : "Continue with Linear"}
            </LoginButton>
          )}
          {!error && (
            <p className={styles.hint}>
              Log in with your Linear workspace account.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
