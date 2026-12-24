import { z } from "zod";

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Display name cannot be empty.")
  .max(100, "Display name must be 100 characters or fewer.");

export const newPasswordSchema = z
  .string()
  .min(8, "Your password must be at least 8 characters.")
  .max(128, "Your password must be 128 characters or fewer.");
