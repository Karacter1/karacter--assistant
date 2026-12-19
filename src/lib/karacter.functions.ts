import { createServerFn } from "@tanstack/react-start";
import { GatewayError, streamResponse, type ResponsesInputItem } from "@lovable.dev/ai-gateway";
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

function toResponsesInput(message: TextMessage): ResponsesInputItem {
  if (message.role === "user") {
    return { role: "user", content: [{ type: "input_text", text: message.content }] };
  }
  return { role: "assistant", content: [{ type: "output_text", text: message.content }] };
}

function logGatewayFailure(error: unknown, runId: string) {
  if (error instanceof GatewayError) {
    console.error("KARACTER AI text reply failed", {
      runId,
      code: error.code,
      httpStatus: error.httpStatus ?? null,
      outcome: error.outcome,
      recovery: error.recovery?.action ?? null,
      ids: error.ids ?? {},
    });
    return;
  }
  console.error("KARACTER AI text reply failed", {
    runId,
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
}

export const askKaracter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => requestSchema.parse(input))
  .handler(async ({ data }) => {
    const runId = crypto.randomUUID();
    const input = data.messages.map(toResponsesInput);

    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        input,
        instructions:
          "You are KARACTER AI, an original, composed personal assistant. Reply in articulate, natural British English with subtle wit and clear uncertainty. Use only this conversation; you cannot access live services, devices, or personal history. No services are connected, so never claim to execute or verify an external action. For a device or app request, say plainly that it is not connected and ask which service the person would like to connect later. Ask permission before any future external action. Keep the answer concise unless asked for detail.",
      }, { runId });

      let completed = false;
      let incomplete = false;
      let answer = "";

      for await (const event of stream) {
        if (event.type === "response.output_text.delta") answer += event.delta;
        if (event.type === "response.completed") completed = event.response.status === "completed";
        if (event.type === "response.incomplete") incomplete = true;
      }

      if (!completed || incomplete || !answer.trim()) {
        throw new Error("KARACTER AI text response did not complete");
      }

      return { answer: answer.trim(), error: null };
    } catch (error) {
      logGatewayFailure(error, runId);
      return {
        answer: "",
        error: "KARACTER AI couldn’t complete that reply. Your message is still here.",
      };
    }
  });
