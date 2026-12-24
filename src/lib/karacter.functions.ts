import { createServerFn } from "@tanstack/react-start";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1600),
});

const requestSchema = z
  .object({
    messages: z.array(messageSchema).min(1).max(12),
  })
  .strict();

type TextMessage = z.infer<typeof messageSchema>;

function logGeminiFailure(error: unknown, runId: string) {
  console.error("KARACTER AI text reply failed", {
    runId,
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
}

export const askKaracter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => requestSchema.parse(input))
  .handler(async ({ data }) => {
    const runId = crypto.randomUUID();

    try {
      const apiKey = process.env["GEMINI_API_KEY"] ?? process.env["GOOGLE_API_KEY"];
      if (!apiKey) throw new Error("GEMINI_API_KEY (or GOOGLE_API_KEY) is not configured");

      const client = new GoogleGenAI({ apiKey });
      const response = await client.models.generateContent({
        model: process.env["GEMINI_MODEL"] ?? "gemini-2.5-flash",
        contents: data.messages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }],
        })),
        config: {
          systemInstruction:
            "You are KARACTER AI, an original, composed personal assistant. Reply in articulate, natural British English with subtle wit and clear uncertainty. Use only this conversation; you cannot access live services, devices, or personal history. No services are connected, so never claim to execute or verify an external action. For a device or app request, say plainly that it is not connected and ask which service the person would like to connect later. Ask permission before any future external action. Keep the answer concise unless asked for detail.",
          maxOutputTokens: 700,
        },
      });
      const answer = response.text?.trim();
      if (!answer) throw new Error("KARACTER AI text response was empty");

      return { answer, error: null };
    } catch (error) {
      logGeminiFailure(error, runId);
      return {
        answer: "",
        error: "KARACTER AI couldn’t complete that reply. Your message is still here.",
      };
    }
  });
