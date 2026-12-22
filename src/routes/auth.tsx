import { useState, type FormEvent } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseSession } from "@/hooks/use-supabase-session";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — KARACTER" },
      {
        name: "description",
        content: "Sign in to KARACTER with your email and password, or create a new account.",
      },
    ],
  }),
  component: AuthPage,
});

const MIN_PASSWORD_LENGTH = 8;

type AuthMode = "signin" | "signup";

function describeAuthError(error: { message: string }, mode: AuthMode): string {
  const message = error.message.toLowerCase();
  if (message.includes("invalid login credentials")) {
    return "Email or password is incorrect.";
  }
  if (message.includes("already registered") || message.includes("already been registered")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (message.includes("password")) {
    return `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (message.includes("email")) {
    return "That email address doesn’t look valid.";
  }
  return mode === "signin"
    ? "KARACTER couldn’t sign you in. Please try again."
    : "KARACTER couldn’t create your account. Please try again.";
}

function AuthPage() {
  const { session, authReady } = useSupabaseSession();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (authReady && session) {
    return <Navigate to="/app" replace />;
  }

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password || pending) return;

    setPending(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) throw signInError;
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setNotice("Account created. Check your email to confirm your address, then sign in.");
          setPassword("");
          setMode("signin");
          return;
        }
      }
      setPassword("");
    } catch (caught) {
      const authError = caught as { message: string };
      console.error("Supabase authentication failed", authError);
      setError(describeAuthError(authError, mode));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="karacter-shell flex min-h-screen items-center justify-center px-6 py-12">
      <div className="karacter-grid-background" aria-hidden="true" />
      <section
        className="hud-panel relative z-10 w-full max-w-md p-6 sm:p-8"
        aria-labelledby="auth-title"
      >
        <div className="karacter-wordmark mb-8">
          <div className="brand-glyph" aria-hidden="true">
            K
          </div>
          <div>
            <div className="brand-name">KARACTER</div>
            <div className="brand-edition">Personal intelligence</div>
          </div>
        </div>
        <div className="intro-kicker">Secure access // Supabase Auth</div>
        <h1 className="workspace-title mt-2 text-3xl" id="auth-title">
          {mode === "signin" ? "Sign in" : "Create your account"}
        </h1>
        <p className="workspace-subtitle mb-6">
          {mode === "signin"
            ? "Use your email address and password."
            : "Choose an email address and a password to get started."}
        </p>

        <div className="mb-6 flex gap-2" role="tablist" aria-label="Authentication mode">
          <Button
            type="button"
            variant={mode === "signin" ? "secondary" : "outline"}
            size="sm"
            aria-pressed={mode === "signin"}
            onClick={() => switchMode("signin")}
          >
            Sign in
          </Button>
          <Button
            type="button"
            variant={mode === "signup" ? "secondary" : "outline"}
            size="sm"
            aria-pressed={mode === "signup"}
            onClick={() => switchMode("signup")}
          >
            Create account
          </Button>
        </div>

        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <div>
            <label className="micro-label block" htmlFor="auth-email">
              EMAIL ADDRESS
            </label>
            <Input
              autoComplete="email"
              className="border-hud-line bg-background/70"
              id="auth-email"
              onChange={(event) => setEmail(event.currentTarget.value)}
              required
              type="email"
              value={email}
            />
          </div>
          <div>
            <label className="micro-label block" htmlFor="auth-password">
              PASSWORD
            </label>
            <Input
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="border-hud-line bg-background/70"
              id="auth-password"
              minLength={MIN_PASSWORD_LENGTH}
              onChange={(event) => setPassword(event.currentTarget.value)}
              required
              type="password"
              value={password}
            />
            {mode === "signup" && (
              <p className="mt-1 text-xs text-muted-foreground">
                At least {MIN_PASSWORD_LENGTH} characters.
              </p>
            )}
          </div>
          <Button
            className="w-full"
            disabled={pending || !email.trim() || password.length < MIN_PASSWORD_LENGTH}
            type="submit"
          >
            {pending
              ? mode === "signin"
                ? "Signing in…"
                : "Creating account…"
              : mode === "signin"
                ? "Sign in"
                : "Create account"}
          </Button>
        </form>

        {notice && (
          <p className="mt-4 text-sm text-hud-green" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <p className="mt-6 text-sm text-muted-foreground">
          {mode === "signin" ? "No account yet?" : "Already have an account?"}{" "}
          <button
            className="text-foreground underline underline-offset-4"
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin" ? "Create one" : "Sign in"}
          </button>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          <Link className="underline underline-offset-4" to="/">
            Back to the landing page
          </Link>
        </p>
      </section>
    </main>
  );
}
