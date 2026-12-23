import type { Language } from "@elevenlabs/client";

export type VoicePreference = {
  /** Stable identifier stored in public.profiles.preferred_voice. */
  id: string;
  label: string;
  language: string;
  gender: "male" | "female";
  description: string;
  /**
   * ElevenLabs voice ID from your Voice Library. Leave empty to fall back to
   * the conversational agent's default voice. Paste the ID from the
   * ElevenLabs dashboard (Voice Library → voice → ID) to activate it.
   */
  elevenlabsVoiceId: string;
  /** ElevenLabs conversation language code applied per session. */
  elevenlabsLanguage?: Language;
};

export const VOICE_PREFERENCES: readonly VoicePreference[] = [
  {
    id: "en-GB-female",
    label: "British — Female",
    language: "English (UK)",
    gender: "female",
    description: "British English, female voice",
    elevenlabsVoiceId: "hpp4J3VqNfWAUOO0d1Us",
    elevenlabsLanguage: "en",
  },
  {
    id: "en-GB-male",
    label: "British — Male",
    language: "English (UK)",
    gender: "male",
    description: "British English, male voice",
    elevenlabsVoiceId: "BJHw6P7SnhyScYuI5AW5",
    elevenlabsLanguage: "en",
  },
  {
    id: "en-US-female",
    label: "American — Female",
    language: "English (US)",
    gender: "female",
    description: "American English, female voice",
    elevenlabsVoiceId: "eXpIbVcVbLo8ZJQDlDnl",
    elevenlabsLanguage: "en",
  },
  {
    id: "en-US-male",
    label: "American — Male",
    language: "English (US)",
    gender: "male",
    description: "American English, male voice",
    elevenlabsVoiceId: "JBFqnCBsd6RMkjVDRZzb",
    elevenlabsLanguage: "en",
  },
  {
    id: "en-NG-female",
    label: "Nigerian Pidgin — Female",
    language: "Nigerian Pidgin",
    gender: "female",
    description: "Nigerian Pidgin, female voice",
    elevenlabsVoiceId: "",
    elevenlabsLanguage: "en",
  },
  {
    id: "en-NG-male",
    label: "Nigerian Pidgin — Male",
    language: "Nigerian Pidgin",
    gender: "male",
    description: "Nigerian Pidgin, male voice",
    elevenlabsVoiceId: "",
    elevenlabsLanguage: "en",
  },
  {
    id: "pt-PT-female",
    label: "Portuguese — Female",
    language: "Portuguese",
    gender: "female",
    description: "Portuguese, female voice",
    elevenlabsVoiceId: "iScHbNW8K33gNo3lGgbo",
    elevenlabsLanguage: "pt",
  },
  {
    id: "pt-PT-male",
    label: "Portuguese — Male",
    language: "Portuguese",
    gender: "male",
    description: "Portuguese, male voice",
    elevenlabsVoiceId: "RJeuT9DsnIXyxLZG6HuV",
    elevenlabsLanguage: "pt",
  },
  {
    id: "es-ES-female",
    label: "Spanish — Female",
    language: "Spanish",
    gender: "female",
    description: "Spanish, female voice",
    elevenlabsVoiceId: "CWManVshWk8Bl56jXHbN",
    elevenlabsLanguage: "es",
  },
  {
    id: "es-ES-male",
    label: "Spanish — Male",
    language: "Spanish",
    gender: "male",
    description: "Spanish, male voice",
    elevenlabsVoiceId: "wym3FKcBifj7JI0qmZjy",
    elevenlabsLanguage: "es",
  },
] as const;

export const DEFAULT_VOICE_PREFERENCE = "en-GB-female";

export function isVoicePreferenceId(value: unknown): value is string {
  return typeof value === "string" && VOICE_PREFERENCES.some((voice) => voice.id === value);
}

export function getVoicePreference(id: string): VoicePreference | undefined {
  return VOICE_PREFERENCES.find((voice) => voice.id === id);
}

/** Resolves a preference to its ElevenLabs voice ID, or undefined to use the agent default. */
export function getElevenLabsVoiceId(id: string): string | undefined {
  const voiceId = getVoicePreference(id)?.elevenlabsVoiceId;
  return voiceId ? voiceId : undefined;
}

/** Resolves a preference to its ElevenLabs conversation language, if set. */
export function getElevenLabsLanguage(id: string): Language | undefined {
  return getVoicePreference(id)?.elevenlabsLanguage;
}
