import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { getSupabaseUserId } from "./auth.server";

function unauthorized(message: string) {
  return Object.assign(new Error(message), { statusCode: 401 });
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
