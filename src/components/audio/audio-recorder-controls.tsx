import { Mic, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatAudioDuration,
  formatAudioSize,
  type AudioRecorderStatus,
  type RecordedAudio,
} from "@/lib/audio-recordings";

type AudioRecorderControlsProps = {
  status: AudioRecorderStatus;
  recordedAudio: RecordedAudio | null;
  isSaving: boolean;
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
  onSave: () => void;
  onDiscard: () => void;
};

export function AudioRecorderControls({
  status,
  recordedAudio,
  isSaving,
  onStart,
  onStop,
  onCancel,
  onSave,
  onDiscard,
}: AudioRecorderControlsProps) {
  return (
    <div className="audio-recorder-controls">
      {status === "idle" && !recordedAudio && (
        <Button onClick={onStart} type="button">
          <Mic aria-hidden="true" />
          Record audio
        </Button>
      )}
      {status === "starting" && (
        <Button disabled type="button">
          <Mic aria-hidden="true" />
          Requesting microphone…
        </Button>
      )}
      {status === "recording" && (
        <>
          <Button onClick={onStop} type="button">
            <Square aria-hidden="true" />
            Stop recording
          </Button>
          <Button onClick={onCancel} type="button" variant="ghost">
            Cancel
          </Button>
        </>
      )}
      {status === "processing" && <p role="status">Finishing recording…</p>}
      {recordedAudio && status === "idle" && (
        <div className="audio-preview">
          <audio
            aria-label="Recording preview"
            className="native-audio"
            controls
            preload="metadata"
            src={recordedAudio.previewUrl}
          />
          <p className="audio-preview-meta">
            {formatAudioDuration(recordedAudio.durationSeconds)} ·{" "}
            {formatAudioSize(recordedAudio.blob.size)}
          </p>
          <div className="audio-preview-actions">
            <Button disabled={isSaving} onClick={onSave} type="button">
              {isSaving ? "Saving…" : "Save recording"}
            </Button>
            <Button disabled={isSaving} onClick={onStart} type="button" variant="outline">
              Record again
            </Button>
            <Button disabled={isSaving} onClick={onDiscard} type="button" variant="ghost">
              Discard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
