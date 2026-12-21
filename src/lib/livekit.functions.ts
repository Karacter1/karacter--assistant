import { createServerFn } from "@tanstack/react-start";
import { AccessToken, LiveKitAPI } from "livekit-server-sdk";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AGENT_NAME = "karacter";

export const createLiveKitSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const livekitUrl = process.env["LIVEKIT_URL"];
    const apiKey = process.env["LIVEKIT_API_KEY"];
    const apiSecret = process.env["LIVEKIT_API_SECRET"];
    if (!livekitUrl || !apiKey || !apiSecret) {
      throw new Error("LiveKit is not configured");
    }

    const browserUrl = new URL(livekitUrl);
    if (browserUrl.protocol !== "wss:" && browserUrl.protocol !== "https:") {
      throw new Error("LIVEKIT_URL must use wss:// or https://");
    }
    const apiUrl = new URL(browserUrl);
    apiUrl.protocol = "https:";

    const roomName = `karacter-${crypto.randomUUID()}`;
    const identity = `user-${crypto.randomUUID()}`;
    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity,
      name: "KARACTER user",
      ttl: "10m",
    });
    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canPublishData: true,
      canSubscribe: true,
    });

    const api = new LiveKitAPI({
      host: apiUrl.origin,
      apiKey,
      secret: apiSecret,
    });
    await api.agentDispatch.createDispatch(roomName, AGENT_NAME);

    return {
      serverUrl: browserUrl.origin,
      token: await accessToken.toJwt(),
    };
  });
