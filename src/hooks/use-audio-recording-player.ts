import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { AudioRecording } from "@/lib/audio-recordings";
import { getAudioRecordingUrl } from "@/integrations/supabase/audio-recordings";

export function useAudioRecordingPlayer(recording: AudioRecording) {
  const [requested, setRequested] = useState(false);
  const playerQuery = useQuery({
    queryKey: ["audio-recording-url", recording.id],
    queryFn: () => getAudioRecordingUrl(recording),
    enabled: requested,
    retry: false,
    staleTime: 30_000,
  });

  return {
    requested,
    requestPlayback: () => setRequested(true),
    url: playerQuery.data ?? null,
    isLoading: requested && playerQuery.isLoading,
    error: playerQuery.error,
    reload: playerQuery.refetch,
  };
}
