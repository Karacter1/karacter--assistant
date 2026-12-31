import { createFileRoute } from "@tanstack/react-router";

import { getSupabaseUserId } from "@/integrations/supabase/auth-middleware";
import { webSearchRequestSchema } from "@/lib/karacter.functions";
import { runPersistentWebSearch } from "@/lib/karacter-search-service";

async function authenticate(request: Request): Promise<string | null> {
  const authorization = request.headers.get("authorization");
  const match = authorization && /^Bearer ([^\s]+)$/.exec(authorization);
  const accessToken = match?.[1];
  return accessToken ? getSupabaseUserId(accessToken) : null;
}

function unauthorized() {
  return Response.json(
    { error: "Unauthorized: a valid bearer token is required." },
    { status: 401 },
  );
}

export const Route = createFileRoute("/api/karacter-search")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const userId = await authenticate(request);
        if (!userId) return unauthorized();

        const body = await request.json().catch(() => null);
        const parsed = webSearchRequestSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: "Invalid search request" }, { status: 400 });
        }

        try {
          const result = await runPersistentWebSearch({
            userId,
            query: parsed.data.query,
            conversationId: parsed.data.conversationId,
            searchContext: parsed.data.searchContext ?? [],
          });
          return Response.json({ ...result, error: null });
        } catch (error) {
          console.error("KARACTER HTTP search failed", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          return Response.json(
            { error: "KARACTER AI couldn’t complete that request." },
            { status: 502 },
          );
        }
      },
    },
  },
});
