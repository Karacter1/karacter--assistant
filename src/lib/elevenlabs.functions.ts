import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  getElevenLabsLanguage,
  getElevenLabsVoiceId,
  isVoicePreferenceId,
} from "@/lib/elevenlabs-voices";

const requestSchema = z
  .object({
    voicePreference: z.string().optional(),
  })
  .strict();

export const createElevenLabsSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => requestSchema.parse(input))
  .handler(async ({ data }) => {
    const apiKey = process.env["XI_API_KEY"];
    const agentId = process.env["ELEVENLABS_AGENT_ID"];
    if (!apiKey || !agentId) throw new Error("ElevenLabs is not configured");

    const voiceId =
      data.voicePreference && isVoicePreferenceId(data.voicePreference)
        ? getElevenLabsVoiceId(data.voicePreference)
        : undefined;
    const language =
      data.voicePreference && isVoicePreferenceId(data.voicePreference)
        ? getElevenLabsLanguage(data.voicePreference)
        : undefined;

    const url = new URL("https://api.elevenlabs.io/v1/convai/conversation/get_signed_url");
    url.searchParams.set("agent_id", agentId);
    const response = await fetch(url, { headers: { "xi-api-key": apiKey } });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("ElevenLabs signed URL request failed", response.status, detail.slice(0, 300));
      throw new Error(`Could not create an ElevenLabs voice session (HTTP ${response.status})`);
    }
    const payload = (await response.json()) as { signed_url?: unknown };
    if (typeof payload.signed_url !== "string" || !payload.signed_url) {
      throw new Error("ElevenLabs returned an invalid session");
    }

    return { signedUrl: payload.signed_url, voiceId: voiceId ?? null, language: language ?? null };
  });
