const ERRORS: Record<string, string> = {
  cancelled: "Login was cancelled.",
  expired: "Login expired. Please try again.",
  failed: "Something went wrong. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <main>
      <h1>side.dot</h1>
      {message && <p role="alert">{message}</p>}
      <form action="/api/auth/login">
        <button type="submit">Log in with Linear</button>
      </form>
    </main>
  );
}
