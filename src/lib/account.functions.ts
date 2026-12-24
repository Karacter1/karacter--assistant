import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId as string | undefined;
    if (!userId) throw new Error("Unauthorized");

    const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!serviceRoleKey || !url) throw new Error("Account deletion is not configured");

    // The service role key never reaches the browser; it is used only here to
    // delete the authenticated user's own account (cascades to their data).
    const admin = createClient<Database>(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      console.error("Account deletion failed", error);
      throw new Error("Could not delete your account. Please try again.");
    }
    return { deleted: true };
  });
