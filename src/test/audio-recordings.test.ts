import { describe, expect, expectTypeOf, it } from "vitest";

import type { AppDatabase } from "@/integrations/supabase/app-schema";
import {
  AUDIO_RECORDINGS_BUCKET,
  MAX_AUDIO_RECORDING_BYTES,
  AudioRecordingError,
  formatAudioDuration,
  formatAudioSize,
  getAudioFileExtension,
  getAudioRecordingErrorMessage,
  normalizeAudioMimeType,
  toAudioRecording,
  validateAudioBlob,
  type AudioRecordingRow,
} from "@/lib/audio-recordings";

const row: AudioRecordingRow = {
  id: "recording-id",
  user_id: "user-id",
  conversation_id: null,
  storage_bucket: AUDIO_RECORDINGS_BUCKET,
  storage_path: "user-id/recording-id.webm",
  mime_type: "audio/webm",
  size_bytes: 2048,
  duration_seconds: 65,
  created_at: "2026-01-01T00:00:00.000Z",
};

describe("audio recording contracts", () => {
  it("exposes the generated table through the app schema", () => {
    expectTypeOf<
      AppDatabase["public"]["Tables"]["audio_recordings"]["Row"]
    >().toEqualTypeOf<AudioRecordingRow>();
  });

  it("maps database rows to frontend models", () => {
    expect(toAudioRecording(row)).toEqual({
      id: row.id,
      conversationId: null,
      storageBucket: row.storage_bucket,
      storagePath: row.storage_path,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      durationSeconds: row.duration_seconds,
      createdAt: row.created_at,
    });
  });
});

describe("audio recording validation", () => {
  it("normalizes recorder MIME parameters and WAV aliases", () => {
    expect(normalizeAudioMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(normalizeAudioMimeType("audio/x-wav")).toBe("audio/wav");
    expect(normalizeAudioMimeType("video/mp4")).toBeNull();
  });

  it("maps supported MIME types to safe file extensions", () => {
    expect(getAudioFileExtension("audio/mpeg")).toBe("mp3");
    expect(getAudioFileExtension("audio/mp4")).toBe("m4a");
  });

  it("rejects empty and unsupported blobs", () => {
    expect(() => validateAudioBlob(new Blob([], { type: "audio/webm" }))).toThrowError(
      AudioRecordingError,
    );
    expect(() => validateAudioBlob(new Blob(["text"], { type: "text/plain" }))).toThrowError(
      "unsupported audio format",
    );
  });

  it("rejects blobs over the upload limit", () => {
    const blob = new Blob([new Uint8Array(MAX_AUDIO_RECORDING_BYTES + 1)], {
      type: "audio/webm",
    });

    expect(() => validateAudioBlob(blob)).toThrowError("25 MB limit");
  });
});

describe("audio recording formatting", () => {
  it("formats durations and sizes for the library", () => {
    expect(formatAudioDuration(65)).toBe("1:05");
    expect(formatAudioDuration(3661)).toBe("1:01:01");
    expect(formatAudioDuration(null)).toBe("Unknown length");
    expect(formatAudioSize(512)).toBe("512 B");
    expect(formatAudioSize(2048)).toBe("2.0 KB");
  });

  it("preserves useful error messages", () => {
    expect(getAudioRecordingErrorMessage("Microphone permission was denied.")).toBe(
      "Microphone permission was denied.",
    );
    expect(getAudioRecordingErrorMessage(new Error("Upload failed"))).toBe("Upload failed");
    expect(getAudioRecordingErrorMessage(null)).toContain("could not be completed");
  });
});
