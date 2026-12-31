import { createClient } from "@supabase/supabase-js";
import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import type { Database } from "./types";

function unauthorized(message: string) {
  return Object.assign(new Error(message), { statusCode: 401 });
}

export async function getSupabaseUserId(accessToken: string): Promise<string | null> {
  if (accessToken.split(".").length !== 3) return null;

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    throw new Error("Supabase server configuration is missing.");
  }

  const client = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getClaims(accessToken);

  if (error || typeof data?.claims?.sub !== "string") return null;
  return data.claims.sub;
}

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();
    const authorization = request?.headers.get("authorization");
    const match = authorization && /^Bearer ([^\s]+)$/.exec(authorization);
    const accessToken = match?.[1];

    if (!accessToken) {
      throw unauthorized("Unauthorized: a valid bearer token is required.");
    }

    const userId = await getSupabaseUserId(accessToken);
    if (!userId) {
      throw unauthorized("Unauthorized: the Supabase session is invalid or expired.");
    }

    return next({ context: { userId } });
  },
);
