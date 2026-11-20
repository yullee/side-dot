"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@essenti/ui";

import styles from "./LoginButton.module.css";

type Props = {
  returnTo: string;
  children: ReactNode;
};

export default function LoginButton({ returnTo, children }: Props) {
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return (
    <form
      action="/api/auth/login"
      className={styles.root}
      onSubmit={() => setPending(true)}
    >
      {returnTo !== "/" && (
        <input type="hidden" name="returnTo" value={returnTo} />
      )}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className={styles.button}
        disabled={pending}
      >
        {children}
      </Button>
    </form>
  );
}
