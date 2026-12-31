import {
  AUDIO_RECORDINGS_BUCKET,
  AUDIO_RECORDING_URL_EXPIRES_SECONDS,
  AudioRecordingError,
  getAudioFileExtension,
  toAudioRecording,
  validateAudioBlob,
  type AudioRecording,
  type SaveAudioRecordingInput,
} from "@/lib/audio-recordings";
import { supabase } from "./client";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeDuration(durationSeconds: number | null): number | null {
  if (durationSeconds === null) return null;
  if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
    throw new AudioRecordingError("validation", "The recording duration is invalid.");
  }
  return Math.round(durationSeconds * 1000) / 1000;
}

function assertAudioBucket(bucket: string): void {
  if (bucket !== AUDIO_RECORDINGS_BUCKET) {
    throw new AudioRecordingError(
      "validation",
      "The recording uses an unsupported storage bucket.",
    );
  }
}

export async function listAudioRecordings(): Promise<AudioRecording[]> {
  const { data, error } = await supabase
    .from("audio_recordings")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AudioRecordingError("load", "Could not load saved recordings.", { cause: error });
  }

  return data.map(toAudioRecording);
}

export async function saveAudioRecording(input: SaveAudioRecordingInput): Promise<AudioRecording> {
  if (!UUID_PATTERN.test(input.userId)) {
    throw new AudioRecordingError("validation", "The recording owner is invalid.");
  }

  const mimeType = validateAudioBlob(input.blob);
  const durationSeconds = normalizeDuration(input.durationSeconds);
  const recordingId = crypto.randomUUID();
  const storagePath = `${input.userId}/${recordingId}.${getAudioFileExtension(mimeType)}`;
  const bucket = supabase.storage.from(AUDIO_RECORDINGS_BUCKET);

  const { error: uploadError } = await bucket.upload(storagePath, input.blob, {
    contentType: mimeType,
    upsert: false,
  });

  if (uploadError) {
    throw new AudioRecordingError("upload", "Could not upload the recording.", {
      cause: uploadError,
    });
  }

  const { data, error: metadataError } = await supabase
    .from("audio_recordings")
    .insert({
      id: recordingId,
      conversation_id: input.conversationId ?? null,
      storage_path: storagePath,
      mime_type: mimeType,
      size_bytes: input.blob.size,
      duration_seconds: durationSeconds,
    })
    .select("*")
    .single();

  if (metadataError || !data) {
    const { error: cleanupError } = await bucket.remove([storagePath]);
    if (cleanupError) {
      throw new AudioRecordingError(
        "cleanup",
        "The recording was uploaded but could not be saved, and automatic cleanup also failed. Please contact support.",
        { cause: cleanupError },
      );
    }
    throw new AudioRecordingError("metadata", "Could not save the recording details.", {
      cause: metadataError,
    });
  }

  return toAudioRecording(data);
}

export async function getAudioRecordingUrl(recording: AudioRecording): Promise<string> {
  assertAudioBucket(recording.storageBucket);
  const { data, error } = await supabase.storage
    .from(recording.storageBucket)
    .createSignedUrl(recording.storagePath, AUDIO_RECORDING_URL_EXPIRES_SECONDS);

  if (error || !data?.signedUrl) {
    throw new AudioRecordingError("playback", "Could not open the recording player.", {
      cause: error,
    });
  }

  return data.signedUrl;
}

export async function deleteAudioRecording(recording: AudioRecording): Promise<void> {
  assertAudioBucket(recording.storageBucket);
  const bucket = supabase.storage.from(recording.storageBucket);
  const { data: blob, error: downloadError } = await bucket.download(recording.storagePath);

  if (downloadError || !blob) {
    throw new AudioRecordingError("delete", "Could not prepare the recording for deletion.", {
      cause: downloadError,
    });
  }

  const { error: storageError } = await bucket.remove([recording.storagePath]);
  if (storageError) {
    throw new AudioRecordingError("delete", "Could not delete the audio file.", {
      cause: storageError,
    });
  }

  const { data: deletedRows, error: metadataError } = await supabase
    .from("audio_recordings")
    .delete()
    .eq("id", recording.id)
    .select("id");

  if (!metadataError && deletedRows?.length === 1) return;

  const cause = metadataError ?? new Error("The recording metadata was not deleted.");
  const { error: restoreError } = await bucket.upload(recording.storagePath, blob, {
    contentType: recording.mimeType,
    upsert: false,
  });

  if (restoreError) {
    throw new AudioRecordingError(
      "cleanup",
      "The recording details could not be deleted, and the audio file could not be restored. Please contact support.",
      { cause: restoreError },
    );
  }

  throw new AudioRecordingError(
    "delete",
    "Could not delete the recording details. The audio file was restored; please try again.",
    { cause },
  );
}
