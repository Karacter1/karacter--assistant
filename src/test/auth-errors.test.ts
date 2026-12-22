import { describe, expect, it } from "vitest";

import { describeAuthError } from "@/lib/auth-errors";

describe("describeAuthError", () => {
  it("explains unconfirmed email addresses", () => {
    expect(
      describeAuthError({ message: "Email not confirmed", code: "email_not_confirmed" }, "signin"),
    ).toContain("confirm your email");
    expect(describeAuthError({ message: "Email not confirmed" }, "signin")).toContain(
      "confirm your email",
    );
  });

  it("reports incorrect credentials without revealing which field failed", () => {
    expect(
      describeAuthError(
        { message: "Invalid login credentials", code: "invalid_credentials" },
        "signin",
      ),
    ).toBe("Email or password is incorrect.");
  });

  it("reports already registered accounts", () => {
    expect(
      describeAuthError(
        { message: "User already registered", code: "user_already_exists" },
        "signup",
      ),
    ).toContain("already exists");
  });

  it("reports weak passwords", () => {
    expect(
      describeAuthError(
        { message: "Password should be at least 6 characters.", code: "weak_password" },
        "signup",
      ),
    ).toContain("at least 8 characters");
  });

  it("reports rate limits", () => {
    expect(
      describeAuthError(
        { message: "email rate limit exceeded", code: "over_email_send_rate_limit" },
        "signup",
      ),
    ).toContain("Too many attempts");
  });

  it("reports invalid email addresses", () => {
    expect(
      describeAuthError(
        { message: "Email address is invalid", code: "email_address_invalid" },
        "signup",
      ),
    ).toContain("doesn’t look valid");
  });

  it("falls back to a generic message for unknown errors", () => {
    expect(describeAuthError({ message: "unexpected" }, "signin")).toBe(
      "KARACTER couldn’t sign you in. Please try again.",
    );
    expect(describeAuthError({ message: "unexpected" }, "signup")).toBe(
      "KARACTER couldn’t create your account. Please try again.",
    );
  });
});
