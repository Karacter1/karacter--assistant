import { Play, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAudioRecordingPlayer } from "@/hooks/use-audio-recording-player";
import {
  formatAudioDuration,
  formatAudioSize,
  getAudioRecordingErrorMessage,
  type AudioRecording,
} from "@/lib/audio-recordings";

type AudioRecordingItemProps = {
  recording: AudioRecording;
  isDeleting: boolean;
  onDelete: (recording: AudioRecording) => Promise<void>;
};

export function AudioRecordingItem({ recording, isDeleting, onDelete }: AudioRecordingItemProps) {
  const player = useAudioRecordingPlayer(recording);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = () => {
    setDeleteError(null);
    void onDelete(recording)
      .then(() => setDeleteOpen(false))
      .catch((error: unknown) => setDeleteError(getAudioRecordingErrorMessage(error)));
  };

  return (
    <li className="audio-recording-item">
      <div className="audio-recording-meta">
        <div>
          <span className="micro-label">Recording</span>
          <time dateTime={recording.createdAt}>
            {new Date(recording.createdAt).toLocaleString()}
          </time>
        </div>
        <span>
          {formatAudioDuration(recording.durationSeconds)} · {formatAudioSize(recording.sizeBytes)}
        </span>
      </div>
      {!player.requested && (
        <Button onClick={player.requestPlayback} size="sm" type="button" variant="outline">
          <Play aria-hidden="true" />
          Play recording
        </Button>
      )}
      {player.isLoading && <p role="status">Loading audio player…</p>}
      {player.error && (
        <div className="audio-player-error">
          <p className="voice-alert" role="alert">
            {getAudioRecordingErrorMessage(player.error)}
          </p>
          <Button onClick={() => void player.reload()} size="sm" type="button" variant="outline">
            Retry player
          </Button>
        </div>
      )}
      {player.url && (
        <>
          <audio
            aria-label="Saved recording"
            className="native-audio"
            controls
            preload="none"
            src={player.url}
          />
          <Button onClick={() => void player.reload()} size="sm" type="button" variant="ghost">
            Refresh player
          </Button>
        </>
      )}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogTrigger asChild>
          <Button disabled={isDeleting} size="sm" type="button" variant="ghost">
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="connection-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this recording?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the audio file and its saved details. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p className="voice-alert" role="alert">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                handleDelete();
              }}
            >
              {isDeleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
