import { AudioLines } from "lucide-react";

import { AudioRecorderControls } from "@/components/audio/audio-recorder-controls";
import { AudioRecordingItem } from "@/components/audio/audio-recording-item";
import { Button } from "@/components/ui/button";
import { useAudioLibrary } from "@/hooks/use-audio-library";
import { useAudioRecorder } from "@/hooks/use-audio-recorder";
import { getAudioRecordingErrorMessage } from "@/lib/audio-recordings";

type AudioLibraryProps = {
  userId: string;
  conversationId?: string | null;
};

export function AudioLibrary({ userId, conversationId = null }: AudioLibraryProps) {
  const recorder = useAudioRecorder();
  const library = useAudioLibrary(userId);
  const actionError = recorder.error ?? library.saveError;

  const handleSave = () => {
    if (!recorder.recordedAudio) return;
    void library
      .saveRecording({
        blob: recorder.recordedAudio.blob,
        durationSeconds: recorder.recordedAudio.durationSeconds,
        conversationId,
      })
      .then(() => recorder.discardRecording())
      .catch(() => undefined);
  };

  return (
    <section className="hud-panel audio-library-panel" aria-labelledby="audio-library-title">
      <div className="panel-heading">
        <div className="heading-copy">
          <AudioLines size={17} aria-hidden="true" />
          <h2 className="panel-title" id="audio-library-title">
            Audio library
          </h2>
        </div>
        <span className="panel-state">Private storage</span>
      </div>
      <p className="audio-library-description">
        Record a note, save it privately, and play it back later.
      </p>
      <AudioRecorderControls
        status={recorder.status}
        recordedAudio={recorder.recordedAudio}
        isSaving={library.isSaving}
        onStart={() => void recorder.startRecording()}
        onStop={recorder.stopRecording}
        onCancel={recorder.cancelRecording}
        onSave={handleSave}
        onDiscard={recorder.discardRecording}
      />
      {actionError && (
        <p className="voice-alert" role="alert">
          {getAudioRecordingErrorMessage(actionError)}
        </p>
      )}
      <div className="audio-library-history">
        <div className="panel-heading">
          <h3 className="panel-title">Saved recordings</h3>
          <span className="panel-state">{library.recordings.length}</span>
        </div>
        {library.isLoading && <p role="status">Loading saved recordings…</p>}
        {library.loadError && (
          <div className="audio-load-error">
            <p className="voice-alert" role="alert">
              {getAudioRecordingErrorMessage(library.loadError)}
            </p>
            <Button onClick={() => void library.reload()} size="sm" type="button" variant="outline">
              Try again
            </Button>
          </div>
        )}
        {!library.isLoading && !library.loadError && library.recordings.length === 0 && (
          <div className="empty-state audio-empty">
            <AudioLines size={21} aria-hidden="true" />
            <p>No saved recordings yet.</p>
          </div>
        )}
        {library.recordings.length > 0 && (
          <ul className="audio-recording-list">
            {library.recordings.map((recording) => (
              <AudioRecordingItem
                isDeleting={library.isDeleting}
                key={recording.id}
                onDelete={library.deleteRecording}
                recording={recording}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
