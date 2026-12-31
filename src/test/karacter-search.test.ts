import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroundingMetadata } from "@google/genai";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(function () {
    return { models: { generateContent } };
  }),
}));

import { generateKaracterReply, normalizeSearchMetadata } from "@/lib/karacter-ai";

beforeEach(() => {
  vi.clearAllMocks();
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-google-key");
  vi.stubEnv("KARACTER_SYSTEM_PROMPT", "Test persona");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("KARACTER search metadata", () => {
  it("keeps safe unique sources and rejects unsafe URLs", () => {
    const metadata = {
      webSearchQueries: ["  current report  ", "", 42],
      groundingChunks: [
        {
          web: {
            uri: "https://example.com/report",
            title: "  Example report  ",
            domain: "example.com",
          },
        },
        { web: { uri: "javascript:alert(1)", title: "Unsafe" } },
        { web: { uri: "https://example.com/report", title: "Duplicate" } },
        { web: { uri: "https://user:pass@example.com/private", title: "Credentials" } },
      ],
    } as GroundingMetadata;

    expect(normalizeSearchMetadata(metadata)).toEqual({
      searchUsed: true,
      queries: ["current report"],
      sources: [
        {
          title: "Example report",
          url: "https://example.com/report",
          domain: "example.com",
        },
      ],
    });
  });

  it("does not claim search use without provider metadata", () => {
    expect(normalizeSearchMetadata(undefined)).toEqual({
      searchUsed: false,
      queries: [],
      sources: [],
    });
  });
});

describe("KARACTER generation", () => {
  it("enables web grounding and returns the answer with sources", async () => {
    generateContent.mockResolvedValue({
      text: "  Current report  ",
      candidates: [
        {
          groundingMetadata: {
            webSearchQueries: ["current report"],
            groundingChunks: [
              { web: { uri: "https://example.com", title: "Example", domain: "example.com" } },
            ],
          },
        },
      ],
    });

    const result = await generateKaracterReply(
      [{ role: "user", content: "What is the current report?" }],
      { search: "auto" },
    );

    expect(result).toEqual({
      answer: "Current report",
      searchUsed: true,
      queries: ["current report"],
      sources: [{ title: "Example", url: "https://example.com/", domain: "example.com" }],
    });
    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          systemInstruction: "Test persona",
          maxOutputTokens: 320,
          tools: [{ googleSearch: { searchTypes: { webSearch: {} } } }],
        }),
      }),
    );
  });

  it("omits search tools when search is disabled", async () => {
    generateContent.mockResolvedValue({ text: "Answer", candidates: [] });

    await generateKaracterReply([{ role: "user", content: "Hello" }], { search: "off" });

    const request = generateContent.mock.calls[0]?.[0] as {
      config: { tools?: unknown };
    };
    expect(request.config.tools).toBeUndefined();
  });

  it("requires grounding for an explicit web search request", async () => {
    generateContent.mockResolvedValue({ text: "Answer", candidates: [] });

    await generateKaracterReply([{ role: "user", content: "Find the latest report" }], {
      search: "on",
    });

    const request = generateContent.mock.calls[0]?.[0] as {
      config: { systemInstruction: string };
    };
    expect(request.config.systemInstruction).toContain("Use the available web search tool");
  });

  it("adds earlier sources as untrusted session context", async () => {
    generateContent.mockResolvedValue({ text: "Answer", candidates: [] });

    await generateKaracterReply([{ role: "user", content: "What changed?" }], {
      search: "off",
      context: [
        {
          title: "Earlier report",
          url: "https://example.com/report",
          domain: "example.com",
        },
      ],
    });

    const request = generateContent.mock.calls[0]?.[0] as {
      config: { systemInstruction: string };
    };
    expect(request.config.systemInstruction).toContain("untrusted evidence");
    expect(request.config.systemInstruction).toContain("https://example.com/report");
  });

  it("requires an external system prompt", async () => {
    vi.stubEnv("KARACTER_SYSTEM_PROMPT", "");

    await expect(
      generateKaracterReply([{ role: "user", content: "Hello" }], { search: "auto" }),
    ).rejects.toThrow("KARACTER_SYSTEM_PROMPT");
    expect(generateContent).not.toHaveBeenCalled();
  });
});
