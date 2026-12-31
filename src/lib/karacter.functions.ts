import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateKaracterReply } from "./karacter-ai";
import {
  revealPersistentWebSearchContext,
  runPersistentWebSearch,
} from "./karacter-search-service";
import { isSafeWebUrl } from "./karacter-search";
import type { KaracterReply } from "./karacter-search";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1600),
});

const sourceSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    url: z.string().trim().max(2000).refine(isSafeWebUrl, "Source URL must be HTTP(S)"),
    domain: z.string().trim().min(1).max(180),
  })
  .strict();

const requestSchema = z
  .object({
    messages: z.array(messageSchema).min(1).max(12),
    searchContext: z.array(sourceSchema).max(6).optional(),
    search: z.enum(["auto", "off"]).optional(),
  })
  .strict();

export const webSearchRequestSchema = z
  .object({
    query: z.string().trim().min(1).max(500),
    conversationId: z.string().uuid().optional(),
    searchContext: z.array(sourceSchema).max(6).optional(),
  })
  .strict();

export const revealRequestSchema = z
  .object({
    conversationId: z.string().uuid(),
    resultIds: z.array(z.string().uuid()).min(1).max(6),
  })
  .strict();

function logKaracterFailure(error: unknown, runId: string) {
  console.error("KARACTER AI request failed", {
    runId,
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
}

function failureResult(): KaracterReply {
  return {
    answer: "",
    error: "KARACTER AI couldn’t complete that request. Your message is still here.",
    searchUsed: false,
    queries: [],
    sources: [],
  };
}

export const askKaracter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => requestSchema.parse(input))
  .handler(async ({ data }) => {
    const runId = crypto.randomUUID();

    try {
      const result = await generateKaracterReply(data.messages, {
        search: data.search ?? "auto",
        context: data.searchContext ?? [],
      });
      return { ...result, error: null };
    } catch (error) {
      logKaracterFailure(error, runId);
      return failureResult();
    }
  });

export const searchKaracterWeb = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => webSearchRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const runId = crypto.randomUUID();
    const userId = context.userId as string | undefined;
    if (!userId) throw new Error("Unauthorized");

    try {
      const result = await runPersistentWebSearch({
        userId,
        query: data.query,
        conversationId: data.conversationId,
        searchContext: data.searchContext ?? [],
      });
      return { ...result, error: null };
    } catch (error) {
      logKaracterFailure(error, runId);
      return failureResult();
    }
  });

export const revealKaracterSearchContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => revealRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const runId = crypto.randomUUID();
    const userId = context.userId as string | undefined;
    if (!userId) throw new Error("Unauthorized");

    try {
      const count = await revealPersistentWebSearchContext({
        userId,
        conversationId: data.conversationId,
        resultIds: data.resultIds,
      });
      return { error: null, count };
    } catch (error) {
      logKaracterFailure(error, runId);
      return { error: "Could not confirm the search context as delivered.", count: 0 };
    }
  });
