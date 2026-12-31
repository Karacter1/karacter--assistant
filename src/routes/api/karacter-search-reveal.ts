import { createFileRoute } from "@tanstack/react-router";

import { getSupabaseUserId } from "@/integrations/supabase/auth-middleware";
import { revealRequestSchema } from "@/lib/karacter.functions";
import { revealPersistentWebSearchContext } from "@/lib/karacter-search-service";

async function authenticate(request: Request): Promise<string | null> {
  const authorization = request.headers.get("authorization");
  const match = authorization && /^Bearer ([^\s]+)$/.exec(authorization);
  const accessToken = match?.[1];
  return accessToken ? getSupabaseUserId(accessToken) : null;
}

export const Route = createFileRoute("/api/karacter-search-reveal")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const userId = await authenticate(request);
        if (!userId) {
          return Response.json(
            { error: "Unauthorized: a valid bearer token is required." },
            { status: 401 },
          );
        }

        const body = await request.json().catch(() => null);
        const parsed = revealRequestSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: "Invalid reveal request" }, { status: 400 });
        }

        try {
          const count = await revealPersistentWebSearchContext({
            userId,
            conversationId: parsed.data.conversationId,
            resultIds: parsed.data.resultIds,
          });
          return Response.json({ error: null, count });
        } catch (error) {
          console.error("KARACTER HTTP context reveal failed", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          return Response.json(
            { error: "Could not confirm the search context as delivered." },
            { status: 502 },
          );
        }
      },
    },
  },
});
