import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { AudioRecording, SaveAudioRecordingInput } from "@/lib/audio-recordings";
import {
  deleteAudioRecording,
  listAudioRecordings,
  saveAudioRecording,
} from "@/integrations/supabase/audio-recordings";

export type SaveRecordingInput = Omit<SaveAudioRecordingInput, "userId">;

export function useAudioLibrary(userId: string) {
  const queryClient = useQueryClient();
  const recordingsQuery = useQuery({
    queryKey: ["audio-recordings", userId],
    queryFn: listAudioRecordings,
    enabled: Boolean(userId),
  });

  const saveMutation = useMutation({
    mutationFn: (input: SaveRecordingInput) => saveAudioRecording({ ...input, userId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["audio-recordings", userId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (recording: AudioRecording) => deleteAudioRecording(recording),
    onSuccess: async (_data, recording) => {
      queryClient.removeQueries({ queryKey: ["audio-recording-url", recording.id] });
      await queryClient.invalidateQueries({ queryKey: ["audio-recordings", userId] });
    },
  });

  return {
    recordings: recordingsQuery.data ?? [],
    isLoading: recordingsQuery.isLoading,
    isFetching: recordingsQuery.isFetching,
    loadError: recordingsQuery.error,
    saveError: saveMutation.error,
    isSaving: saveMutation.isPending,
    isDeleting: deleteMutation.isPending,
    deletingRecordingId: deleteMutation.isPending ? deleteMutation.variables?.id : undefined,
    reload: recordingsQuery.refetch,
    saveRecording: saveMutation.mutateAsync,
    deleteRecording: deleteMutation.mutateAsync,
  };
}
