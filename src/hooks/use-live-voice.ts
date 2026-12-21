import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";

import type { createLiveKitSession } from "@/lib/livekit.functions";

export type LiveEvent = {
  type: string;
  error?: { message?: string };
  delta?: string;
  start_ms?: number;
  segment_id?: string;
  finalized?: boolean;
};

type LiveKitSession = Awaited<ReturnType<typeof createLiveKitSession>>;
type LiveOptions = {
  getSession: () => Promise<LiveKitSession>;
  onEvent?: (event: LiveEvent) => void | Promise<void>;
};

type LiveState = {
  status: "idle" | "connecting" | "connected" | "stopping" | "closed";
  error: string | null;
  hasConnected: boolean;
  muted: boolean;
  playbackBlocked: boolean;
};

const initialState: LiveState = {
  status: "idle",
  error: null,
  hasConnected: false,
  muted: false,
  playbackBlocked: false,
};

export function useLiveVoice(options: LiveOptions) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const roomRef = useRef<Room | null>(null);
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
      const room = roomRef.current;
      roomRef.current = null;
      void room?.disconnect();
    };
  }, []);

  const start = useCallback(async () => {
    if (!mounted.current || roomRef.current) return;
    const audio = audioRef.current;
    if (!audio) {
      setCall((previous) => ({ ...previous, error: "Voice playback is not mounted." }));
      return;
    }

    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    setCall({ ...initialState, status: "connecting" });

    const emit = (event: LiveEvent) => {
      try {
        void Promise.resolve(latest.current.onEvent?.(event)).catch(() => {
          console.error("Live UI event handler failed");
        });
      } catch {
        console.error("Live UI event handler failed");
      }
    };

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind !== Track.Kind.Audio) return;
      const element = track.attach(audio);
      void element
        .play()
        .then(() => {
          if (mounted.current && roomRef.current === room) {
            setCall((previous) => ({ ...previous, playbackBlocked: false }));
            emit({ type: "app.playback.resumed" });
          }
        })
        .catch(() => {
          if (mounted.current && roomRef.current === room) {
            setCall((previous) => ({ ...previous, playbackBlocked: true }));
            emit({ type: "app.playback.blocked" });
          }
        });
    });
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach(audio);
      if (audio.srcObject) audio.srcObject = null;
    });
    room.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
      if (!participant) return;
      for (const segment of segments) {
        if (!segment.text) continue;
        emit({
          type: participant.isAgent
            ? "session.output_transcript.delta"
            : "session.input_transcript.delta",
          delta: segment.text,
          start_ms: segment.startTime * 1000,
          segment_id: segment.id,
        });
      }
    });
    room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      const playbackBlocked = !room.canPlaybackAudio;
      if (mounted.current && roomRef.current === room) {
        setCall((previous) => ({ ...previous, playbackBlocked }));
        emit({ type: playbackBlocked ? "app.playback.blocked" : "app.playback.resumed" });
      }
    });
    room.on(RoomEvent.Disconnected, () => {
      if (roomRef.current !== room) return;
      roomRef.current = null;
      audio.srcObject = null;
      if (mounted.current) {
        setCall((previous) => ({
          ...previous,
          status: "closed",
          muted: false,
          playbackBlocked: false,
        }));
      }
      emit({ type: "app.closed" });
    });

    try {
      const session = await latest.current.getSession();
      if (!mounted.current || roomRef.current !== room) return;
      await room.connect(session.serverUrl, session.token);
      await room.localParticipant.setMicrophoneEnabled(true, {
        echoCancellation: true,
        noiseSuppression: true,
      });
      if (!mounted.current || roomRef.current !== room) return;
      setCall({ ...initialState, status: "connected", hasConnected: true });
      emit({ type: "app.connected" });
    } catch (error) {
      if (!mounted.current || roomRef.current !== room) return;
      const message = error instanceof Error ? error.message : "LiveKit voice connection failed.";
      setCall((previous) => ({ ...previous, error: message, status: "stopping" }));
      emit({ type: "app.error", error: { message } });
      await room.disconnect();
    }
  }, []);

  const stop = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    setCall((previous) => ({ ...previous, status: "stopping" }));
    void room.disconnect();
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    const room = roomRef.current;
    if (!room) return;
    void room.localParticipant
      .setMicrophoneEnabled(!muted)
      .then(() => {
        if (mounted.current && roomRef.current === room) {
          setCall((previous) => ({ ...previous, muted }));
        }
      })
      .catch(() => {
        if (mounted.current && roomRef.current === room) {
          setCall((previous) => ({ ...previous, error: "Microphone state could not be changed." }));
        }
      });
  }, []);

  const resumePlayback = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    void room
      .startAudio()
      .then(() => {
        if (mounted.current && roomRef.current === room) {
          setCall((previous) => ({ ...previous, playbackBlocked: false }));
        }
      })
      .catch(() => {
        if (mounted.current && roomRef.current === room) {
          setCall((previous) => ({ ...previous, playbackBlocked: true }));
        }
      });
  }, []);

  return { ...call, audioRef, start, stop, setMuted, resumePlayback };
}
