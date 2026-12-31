import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { KaracterSearchMetadata, KaracterSource } from "./karacter-search";

const DEFAULT_RELEVANCE = 50;
const DEFAULT_CONTEXT_LIMIT = 6;
const SEARCH_CONTEXT_TTL_MS = 24 * 60 * 60 * 1000;

let client: SupabaseClient<Database> | undefined;

function getStore(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env["SUPABASE_URL"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceRoleKey) throw new Error("Search persistence is not configured");

  client = createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export async function ensureSearchConversation(
  userId: string,
  conversationId?: string,
): Promise<string> {
  const store = getStore();
  if (conversationId) {
    const { data, error } = await store
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Conversation not found");
    return data.id;
  }

  const { data: existing, error: lookupError } = await store
    .from("conversations")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return existing.id;

  const { data: created, error: createError } = await store
    .from("conversations")
    .insert({ user_id: userId, session_type: "hybrid", voice_id: "vesper" })
    .select("id")
    .single();
  if (createError) throw createError;
  if (!created) throw new Error("Could not create a search conversation");
  return created.id;
}

export async function deleteExpiredSearchRuns(conversationId: string): Promise<void> {
  const cutoff = new Date(Date.now() - SEARCH_CONTEXT_TTL_MS).toISOString();
  const { error } = await getStore()
    .from("search_runs")
    .delete()
    .eq("conversation_id", conversationId)
    .lt("created_at", cutoff);
  if (error) throw error;
}

export async function getUnrevealedSearchContext(
  conversationId: string,
  userId: string,
  limit = DEFAULT_CONTEXT_LIMIT,
): Promise<KaracterSource[]> {
  const store = getStore();
  const { data: items, error } = await store
    .from("search_context_items")
    .select("result_id")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .is("revealed_at", null)
    .order("relevance", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  if (!items || items.length === 0) return [];

  const resultIds = items.map((item) => item.result_id);
  const { data: results, error: resultsError } = await store
    .from("search_results")
    .select("id, title, url, domain")
    .in("id", resultIds);
  if (resultsError) throw resultsError;

  const resultsById = new Map((results ?? []).map((result) => [result.id, result]));
  return items.flatMap((item) => {
    const result = resultsById.get(item.result_id);
    return result ? [{ title: result.title, url: result.url, domain: result.domain }] : [];
  });
}

export async function recordSearchRun(input: {
  conversationId: string;
  userId: string;
  query: string;
  metadata: KaracterSearchMetadata;
}): Promise<void> {
  const store = getStore();
  const completedAt = new Date().toISOString();
  const { data: run, error: runError } = await store
    .from("search_runs")
    .insert({
      conversation_id: input.conversationId,
      user_id: input.userId,
      query: input.query,
      status: "succeeded",
      provider: "google",
      completed_at: completedAt,
    })
    .select("id")
    .single();
  if (runError) throw runError;
  if (!run) throw new Error("Could not record the search run");

  try {
    if (input.metadata.sources.length > 0) {
      const { data: results, error: resultsError } = await store
        .from("search_results")
        .insert(
          input.metadata.sources.map((source, index) => ({
            run_id: run.id,
            position: index + 1,
            title: source.title,
            url: source.url,
            domain: source.domain,
            snippet: null,
          })),
        )
        .select("id");
      if (resultsError) throw resultsError;
      if (!results || results.length !== input.metadata.sources.length) {
        throw new Error("Could not record all search results");
      }

      const { error: contextError } = await store.from("search_context_items").insert(
        results.map((result) => ({
          conversation_id: input.conversationId,
          user_id: input.userId,
          result_id: result.id,
          relevance: DEFAULT_RELEVANCE,
        })),
      );
      if (contextError) throw contextError;
    }
  } catch (error) {
    await store
      .from("search_runs")
      .update({ status: "failed", error_code: "persistence_failed", completed_at: completedAt })
      .eq("id", run.id);
    throw error;
  }
}

export async function revealSearchContext(input: {
  conversationId: string;
  userId: string;
  resultIds: string[];
}): Promise<number> {
  if (input.resultIds.length === 0) return 0;
  const store = getStore();
  const revealedAt = new Date().toISOString();
  const { data: updated, error } = await store
    .from("search_context_items")
    .update({ revealed_at: revealedAt })
    .eq("conversation_id", input.conversationId)
    .eq("user_id", input.userId)
    .in("result_id", input.resultIds)
    .is("revealed_at", null)
    .select("result_id");
  if (error) throw error;

  const resultIds = updated?.map((item) => item.result_id) ?? [];
  if (resultIds.length > 0) {
    const { error: resultsError } = await store
      .from("search_results")
      .update({ revealed_at: revealedAt })
      .in("id", resultIds);
    if (resultsError) throw resultsError;
  }
  return resultIds.length;
}
