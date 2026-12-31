export const AUDIO_RECORDINGS_BUCKET = "voice-recordings" as const;
export const MAX_AUDIO_RECORDING_BYTES = 25 * 1024 * 1024;
export const AUDIO_RECORDING_URL_EXPIRES_SECONDS = 60;

export const AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/aac",
] as const;

export type AudioMimeType = (typeof AUDIO_MIME_TYPES)[number];

export type AudioRecordingRow = {
  id: string;
  user_id: string;
  conversation_id: string | null;
  storage_bucket: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
  created_at: string;
};

export type AudioRecordingInsert = {
  id?: string;
  user_id?: string;
  conversation_id?: string | null;
  storage_bucket?: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds?: number | null;
  created_at?: string;
};

export type AudioRecordingUpdate = {
  conversation_id?: string | null;
  storage_bucket?: string;
  storage_path?: string;
  mime_type?: string;
  size_bytes?: number;
  duration_seconds?: number | null;
};

export type AudioRecording = {
  id: string;
  conversationId: string | null;
  storageBucket: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number | null;
  createdAt: string;
};

export type AudioRecorderStatus = "idle" | "starting" | "recording" | "processing";

export type RecordedAudio = {
  blob: Blob;
  previewUrl: string;
  durationSeconds: number;
};

export type SaveAudioRecordingInput = {
  userId: string;
  blob: Blob;
  durationSeconds: number | null;
  conversationId?: string | null;
};

export type AudioRecordingErrorCode =
  "validation" | "load" | "upload" | "metadata" | "playback" | "delete" | "cleanup";

export class AudioRecordingError extends Error {
  readonly code: AudioRecordingErrorCode;

  constructor(code: AudioRecordingErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AudioRecordingError";
    this.code = code;
  }
}

export function normalizeAudioMimeType(value: string): AudioMimeType | null {
  const baseType = value.split(";", 1)[0]?.trim().toLowerCase();
  if (!baseType) return null;
  if (baseType === "audio/x-wav") return "audio/wav";
  return AUDIO_MIME_TYPES.find((mimeType) => mimeType === baseType) ?? null;
}

export function getAudioFileExtension(mimeType: AudioMimeType): string {
  switch (mimeType) {
    case "audio/webm":
      return "webm";
    case "audio/ogg":
      return "ogg";
    case "audio/mp4":
      return "m4a";
    case "audio/mpeg":
      return "mp3";
    case "audio/wav":
      return "wav";
    case "audio/aac":
      return "aac";
  }
}

export function validateAudioBlob(blob: Blob): AudioMimeType {
  if (blob.size === 0) {
    throw new AudioRecordingError("validation", "The recording is empty.");
  }
  if (blob.size > MAX_AUDIO_RECORDING_BYTES) {
    throw new AudioRecordingError("validation", "The recording is larger than the 25 MB limit.");
  }
  const mimeType = normalizeAudioMimeType(blob.type);
  if (!mimeType) {
    throw new AudioRecordingError(
      "validation",
      "This browser produced an unsupported audio format.",
    );
  }
  return mimeType;
}

export function toAudioRecording(row: AudioRecordingRow): AudioRecording {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
  };
}

export function getAudioRecordingErrorMessage(error: unknown): string {
  if (typeof error === "string" && error) return error;
  if (error instanceof Error && error.message) return error.message;
  return "The audio recording request could not be completed. Please try again.";
}

export function formatAudioDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "Unknown length";
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

export function formatAudioSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
