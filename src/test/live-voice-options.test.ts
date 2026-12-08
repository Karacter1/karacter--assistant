import { describe, expect, it } from "vitest";

import { DEFAULT_LIVE_VOICE, isLiveVoiceId } from "@/lib/live-voice-options";

describe("KARACTER voice choices", () => {
  it("offers the British English Vesper voice by default", () => {
    expect(DEFAULT_LIVE_VOICE).toBe("vesper");
    expect(isLiveVoiceId("vesper")).toBe(true);
  });

  it("rejects unlisted voice IDs", () => {
    expect(isLiveVoiceId("unlisted-voice")).toBe(false);
  });
});