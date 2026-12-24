import { useCallback, useEffect, useRef, useState } from "react";
import { VoiceConversation, type Language } from "@elevenlabs/client";

export type LiveEvent = {
  type: string;
  error?: { message?: string };
  delta?: string;
  segment_id?: string;
  finalized?: boolean;
};

type LiveSession = { signedUrl: string; voiceId: string | null; language: Language | null };

type LiveState = {
  status: "idle" | "connecting" | "connected" | "stopping" | "closed";
  error: string | null;
  hasConnected: boolean;
  muted: boolean;
};

const initialState: LiveState = {
  status: "idle",
  error: null,
  hasConnected: false,
  muted: false,
};

/** Minimum milliseconds between voice session start attempts. */
const START_COOLDOWN_MS = 4_000;

export function useLiveVoice(options: {
  getSession: (voicePreference: string) => Promise<LiveSession>;
  voicePreference: string;
  onEvent?: (event: LiveEvent) => void | Promise<void>;
}) {
  const conversationRef = useRef<VoiceConversation | null>(null);
  const startCounter = useRef(0);
  const lastStartRef = useRef(0);
  const mounted = useRef(false);
  const latest = useRef(options);
  const [call, setCall] = useState(initialState);

  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      startCounter.current += 1;
      const conversation = conversationRef.current;
      conversationRef.current = null;
      if (conversation) void conversation.endSession();
    };
  }, []);

  const emit = useCallback((event: LiveEvent) => {
    try {
      void Promise.resolve(latest.current.onEvent?.(event)).catch(() => {
        console.error("Live UI event handler failed");
      });
    } catch {
      console.error("Live UI event handler failed");
    }
  }, []);

  const start = useCallback(async () => {
    if (!mounted.current || conversationRef.current) return;
    const now = Date.now();
    if (now - lastStartRef.current < START_COOLDOWN_MS) return;
    lastStartRef.current = now;
    const startId = ++startCounter.current;
    setCall({ ...initialState, status: "connecting" });
    try {
      const session = await latest.current.getSession(latest.current.voicePreference);
      if (!mounted.current || startCounter.current !== startId) return;
      const conversation = await VoiceConversation.startSession({
        signedUrl: session.signedUrl,
        ...(session.voiceId || session.language
          ? {
              overrides: {
                ...(session.voiceId ? { tts: { voiceId: session.voiceId } } : {}),
                ...(session.language ? { agent: { language: session.language } } : {}),
              },
            }
          : {}),
        onConnect: () => {
          if (!mounted.current) return;
          setCall((previous) => ({
            ...previous,
            status: "connected",
            hasConnected: true,
            error: null,
          }));
          emit({ type: "app.connected" });
        },
        onDisconnect: (details) => {
          if (!mounted.current) return;
          conversationRef.current = null;
          console.warn("Voice session disconnected", details);
          if (details.reason === "error") {
            const message = details.message || "Voice session disconnected unexpectedly.";
            setCall((previous) => ({
              ...previous,
              status: "closed",
              muted: false,
              error: message,
            }));
            emit({ type: "app.error", error: { message } });
          } else {
            setCall((previous) => ({ ...previous, status: "closed", muted: false }));
          }
          emit({ type: "app.closed", finalized: true });
        },
        onError: (message) => {
          if (!mounted.current) return;
          setCall((previous) => ({ ...previous, error: message }));
          emit({ type: "app.error", error: { message } });
        },
        onMessage: (payload) => {
          if (!mounted.current || !payload.message) return;
          const segmentId = String(payload.event_id);
          if (payload.role === "user") {
            emit({
              type: "session.input_transcript.delta",
              delta: payload.message,
              segment_id: segmentId,
            });
          } else {
            emit({
              type: "session.output_transcript.delta",
              delta: payload.message,
              segment_id: segmentId,
            });
          }
        },
      });
      if (!mounted.current || startCounter.current !== startId) {
        void conversation.endSession();
        return;
      }
      conversationRef.current = conversation;
    } catch (error) {
      if (!mounted.current || startCounter.current !== startId) return;
      console.error("Voice session failed to start", error);
      const message = error instanceof Error ? error.message : "Voice request failed.";
      setCall((previous) => ({ ...previous, status: "closed", error: message }));
      emit({ type: "app.error", error: { message } });
    }
  }, [emit]);

  const stop = useCallback(() => {
    startCounter.current += 1;
    const conversation = conversationRef.current;
    if (!conversation) {
      setCall((previous) =>
        previous.status === "connecting" ? { ...previous, status: "closed" } : previous,
      );
      return;
    }
    setCall((previous) => ({ ...previous, status: "stopping" }));
    void conversation.endSession();
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    const conversation = conversationRef.current;
    if (!conversation) return;
    conversation.setMicMuted(muted);
    setCall((previous) => ({ ...previous, muted }));
  }, []);

  return { ...call, start, stop, setMuted };
}
