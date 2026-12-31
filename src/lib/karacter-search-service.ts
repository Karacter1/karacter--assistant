import { generateKaracterReply } from "./karacter-ai";
import type { KaracterGeneratedReply } from "./karacter-ai";
import type { KaracterSource } from "./karacter-search";
import {
  deleteExpiredSearchRuns,
  ensureSearchConversation,
  getUnrevealedSearchContext,
  recordSearchRun,
  revealSearchContext,
} from "./karacter-search-store";

const MAX_CONTEXT_SOURCES = 6;

function mergeContext(groups: KaracterSource[][]): KaracterSource[] {
  const sources = new Map<string, KaracterSource>();
  for (const group of groups) {
    for (const source of group) {
      if (!sources.has(source.url)) sources.set(source.url, source);
    }
  }
  return Array.from(sources.values()).slice(0, MAX_CONTEXT_SOURCES);
}

export async function runPersistentWebSearch(input: {
  userId: string;
  query: string;
  conversationId: string | undefined;
  searchContext: KaracterSource[];
}): Promise<KaracterGeneratedReply & { conversationId: string }> {
  const conversationId = await ensureSearchConversation(input.userId, input.conversationId);
  await deleteExpiredSearchRuns(conversationId);
  const storedContext = await getUnrevealedSearchContext(conversationId, input.userId);
  const context = mergeContext([storedContext, input.searchContext]);
  const result = await generateKaracterReply([{ role: "user", content: input.query }], {
    search: "on",
    context,
  });

  if (result.searchUsed) {
    await recordSearchRun({
      conversationId,
      userId: input.userId,
      query: input.query,
      metadata: result,
    });
  }

  return { ...result, conversationId };
}

export async function revealPersistentWebSearchContext(input: {
  userId: string;
  conversationId: string;
  resultIds: string[];
}): Promise<number> {
  return revealSearchContext(input);
}
