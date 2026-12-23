import { describe, expect, it } from "vitest";

import {
  DEFAULT_VOICE_PREFERENCE,
  getElevenLabsLanguage,
  getElevenLabsVoiceId,
  getVoicePreference,
  isVoicePreferenceId,
  VOICE_PREFERENCES,
} from "@/lib/elevenlabs-voices";

describe("voice preference catalog", () => {
  it("offers male and female options for every requested language group", () => {
    const groups = ["en-GB", "en-US", "en-NG", "pt-PT", "es-ES"];
    for (const group of groups) {
      const ids = VOICE_PREFERENCES.map((voice) => voice.id);
      expect(ids).toContain(`${group}-female`);
      expect(ids).toContain(`${group}-male`);
    }
  });

  it("uses unique ids and valid defaults", () => {
    const ids = VOICE_PREFERENCES.map((voice) => voice.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(isVoicePreferenceId(DEFAULT_VOICE_PREFERENCE)).toBe(true);
  });

  it("validates known and unknown preference ids", () => {
    expect(isVoicePreferenceId("en-US-female")).toBe(true);
    expect(isVoicePreferenceId("vesper")).toBe(false);
    expect(isVoicePreferenceId("not-a-voice")).toBe(false);
    expect(isVoicePreferenceId(undefined)).toBe(false);
  });

  it("resolves preferences and maps configured ElevenLabs voice ids", () => {
    expect(getVoicePreference("en-NG-male")?.language).toBe("Nigerian Pidgin");
    expect(getVoicePreference("unknown")).toBeUndefined();
    for (const voice of VOICE_PREFERENCES) {
      expect(getElevenLabsVoiceId(voice.id)).toBe(voice.elevenlabsVoiceId || undefined);
    }
    expect(getElevenLabsVoiceId("unknown")).toBeUndefined();
  });

  it("maps each language group to its ElevenLabs language code", () => {
    expect(getElevenLabsLanguage("en-GB-female")).toBe("en");
    expect(getElevenLabsLanguage("en-NG-male")).toBe("en");
    expect(getElevenLabsLanguage("pt-PT-female")).toBe("pt");
    expect(getElevenLabsLanguage("es-ES-male")).toBe("es");
    expect(getElevenLabsLanguage("unknown")).toBeUndefined();
  });
});
