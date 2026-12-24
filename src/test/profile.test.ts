import { describe, expect, it } from "vitest";

import { displayNameSchema, newPasswordSchema } from "@/lib/profile";

describe("displayNameSchema", () => {
  it("accepts a trimmed display name", () => {
    expect(displayNameSchema.parse("  KARACTER  ")).toBe("KARACTER");
  });

  it("rejects empty and over-long names", () => {
    expect(displayNameSchema.safeParse("   ").success).toBe(false);
    expect(displayNameSchema.safeParse("x".repeat(101)).success).toBe(false);
  });
});

describe("newPasswordSchema", () => {
  it("enforces the minimum and maximum password length", () => {
    expect(newPasswordSchema.safeParse("short").success).toBe(false);
    expect(newPasswordSchema.safeParse("a".repeat(8)).success).toBe(true);
    expect(newPasswordSchema.safeParse("a".repeat(129)).success).toBe(false);
  });
});
