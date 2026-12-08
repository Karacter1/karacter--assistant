export const LIVE_VOICE_OPTIONS = [
  { id: "vesper", label: "Vesper", description: "British English" },
  { id: "marin", label: "Marin", description: "Default voice" },
] as const;

export type LiveVoiceId = (typeof LIVE_VOICE_OPTIONS)[number]["id"];

export const DEFAULT_LIVE_VOICE: LiveVoiceId = "vesper";

export function isLiveVoiceId(value: unknown): value is LiveVoiceId {
  return LIVE_VOICE_OPTIONS.some((voice) => voice.id === value);
}