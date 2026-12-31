import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  ensure: vi.fn(),
  deleteExpired: vi.fn(),
  getContext: vi.fn(),
  record: vi.fn(),
  reveal: vi.fn(),
}));

vi.mock("@/lib/karacter-ai", () => ({
  generateKaracterReply: mocks.generate,
}));

vi.mock("@/lib/karacter-search-store", () => ({
  ensureSearchConversation: mocks.ensure,
  deleteExpiredSearchRuns: mocks.deleteExpired,
  getUnrevealedSearchContext: mocks.getContext,
  recordSearchRun: mocks.record,
  revealSearchContext: mocks.reveal,
}));

import {
  revealPersistentWebSearchContext,
  runPersistentWebSearch,
} from "@/lib/karacter-search-service";
import type { KaracterSource } from "@/lib/karacter-search";

const userId = "123e4567-e89b-42d3-a456-426614174000";
const conversationId = "123e4567-e89b-42d3-a456-426614174001";
const storedSource: KaracterSource = {
  title: "Stored source",
  url: "https://example.com/stored",
  domain: "example.com",
};
const providedSource: KaracterSource = {
  title: "Provided source",
  url: "https://example.com/provided",
  domain: "example.com",
};
const generatedResult = {
  answer: "Answer",
  searchUsed: true,
  queries: ["query"],
  sources: [providedSource],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.ensure.mockResolvedValue(conversationId);
  mocks.deleteExpired.mockResolvedValue(undefined);
  mocks.getContext.mockResolvedValue([storedSource]);
  mocks.record.mockResolvedValue(undefined);
  mocks.reveal.mockResolvedValue(1);
});

describe("persistent web search orchestration", () => {
  it("loads unrevealed context, deduplicates sources, and records the run", async () => {
    mocks.generate.mockResolvedValue(generatedResult);

    const result = await runPersistentWebSearch({
      userId,
      query: "query",
      conversationId: undefined,
      searchContext: [providedSource, storedSource],
    });

    expect(mocks.ensure).toHaveBeenCalledWith(userId, undefined);
    expect(mocks.deleteExpired).toHaveBeenCalledWith(conversationId);
    expect(mocks.getContext).toHaveBeenCalledWith(conversationId, userId);
    expect(mocks.generate).toHaveBeenCalledWith([{ role: "user", content: "query" }], {
      search: "on",
      context: [storedSource, providedSource],
    });
    expect(mocks.record).toHaveBeenCalledWith({
      conversationId,
      userId,
      query: "query",
      metadata: generatedResult,
    });
    expect(result).toEqual({ ...generatedResult, conversationId });
  });

  it("does not record a run without provider search metadata", async () => {
    mocks.generate.mockResolvedValue({
      ...generatedResult,
      searchUsed: false,
      queries: [],
      sources: [],
    });

    await runPersistentWebSearch({
      userId,
      query: "query",
      conversationId,
      searchContext: [],
    });

    expect(mocks.record).not.toHaveBeenCalled();
  });

  it("marks context revealed only through the explicit reveal operation", async () => {
    const resultIds = ["123e4567-e89b-42d3-a456-426614174002"];

    await expect(
      revealPersistentWebSearchContext({ userId, conversationId, resultIds }),
    ).resolves.toBe(1);
    expect(mocks.reveal).toHaveBeenCalledWith({ userId, conversationId, resultIds });
    expect(mocks.record).not.toHaveBeenCalled();
  });
});
