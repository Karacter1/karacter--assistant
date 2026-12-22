export const MIN_PASSWORD_LENGTH = 8;

export type AuthMode = "signin" | "signup";

export type AuthErrorLike = { message: string; code?: string };

export function describeAuthError(error: AuthErrorLike, mode: AuthMode): string {
  const code = error.code ?? "";
  const message = error.message.toLowerCase();

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Please confirm your email address first. Check your inbox for the confirmation link, then sign in.";
  }
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Email or password is incorrect.";
  }
  if (code === "user_already_exists" || message.includes("already registered")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (code.includes("rate_limit")) {
    return "Too many attempts right now. Please wait a minute and try again.";
  }
  if (
    code === "email_address_invalid" ||
    code === "validation_failed" ||
    (message.includes("email") && message.includes("invalid"))
  ) {
    return "That email address doesn’t look valid.";
  }
  return mode === "signin"
    ? "KARACTER couldn’t sign you in. Please try again."
    : "KARACTER couldn’t create your account. Please try again.";
}
