import { createClient } from "@supabase/supabase-js";

import type { Database } from "./types";

export async function getSupabaseUserId(accessToken: string): Promise<string | null> {
  if (accessToken.split(".").length !== 3) return null;

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    throw new Error("Supabase server configuration is missing.");
  }

  const client = createClient<Database>(url, key, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  const { data, error } = await client.auth.getClaims(accessToken);

  if (error || typeof data?.claims?.sub !== "string") return null;
  return data.claims.sub;
}
