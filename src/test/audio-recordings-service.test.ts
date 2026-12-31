import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AudioRecordingRow } from "@/lib/audio-recordings";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
  createSignedUrl: vi.fn(),
  from: vi.fn(),
  storageFrom: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: mocks.from,
    storage: { from: mocks.storageFrom },
  },
}));

import {
  deleteAudioRecording,
  getAudioRecordingUrl,
  saveAudioRecording,
} from "@/integrations/supabase/audio-recordings";
import { AUDIO_RECORDINGS_BUCKET, toAudioRecording } from "@/lib/audio-recordings";

const userId = "123e4567-e89b-42d3-a456-426614174000";
const recordingId = "123e4567-e89b-42d3-a456-426614174001";
const row: AudioRecordingRow = {
  id: recordingId,
  user_id: userId,
  conversation_id: null,
  storage_bucket: AUDIO_RECORDINGS_BUCKET,
  storage_path: `${userId}/${recordingId}.webm`,
  mime_type: "audio/webm",
  size_bytes: 5,
  duration_seconds: 1.234,
  created_at: "2026-01-01T00:00:00.000Z",
};
const recording = toAudioRecording(row);
const blob = new Blob(["audio"], { type: "audio/webm;codecs=opus" });

function mockInsert(result: { data: AudioRecordingRow | null; error: Error | null }) {
  const single = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ single });
  const insert = vi.fn().mockReturnValue({ select });
  mocks.from.mockReturnValue({ insert });
  return { insert, select, single };
}

function mockDelete(result: { data: { id: string }[] | null; error: Error | null }) {
  const select = vi.fn().mockResolvedValue(result);
  const eq = vi.fn().mockReturnValue({ select });
  const deleteMock = vi.fn().mockReturnValue({ eq });
  mocks.from.mockReturnValue({ delete: deleteMock });
  return { deleteMock, eq, select };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue(recordingId) });
  mocks.storageFrom.mockReturnValue({
    upload: mocks.upload,
    remove: mocks.remove,
    download: mocks.download,
    createSignedUrl: mocks.createSignedUrl,
  });
});

describe("audio recording service", () => {
  it("uploads binary audio and inserts its metadata", async () => {
    mocks.upload.mockResolvedValue({ data: { path: row.storage_path }, error: null });
    const { insert } = mockInsert({ data: row, error: null });

    await expect(saveAudioRecording({ userId, blob, durationSeconds: 1.23456 })).resolves.toEqual(
      recording,
    );

    expect(mocks.upload).toHaveBeenCalledWith(row.storage_path, blob, {
      contentType: "audio/webm",
      upsert: false,
    });
    expect(insert).toHaveBeenCalledWith({
      id: recordingId,
      conversation_id: null,
      storage_path: row.storage_path,
      mime_type: "audio/webm",
      size_bytes: blob.size,
      duration_seconds: 1.235,
    });
  });

  it("removes an uploaded object when metadata insertion fails", async () => {
    mocks.upload.mockResolvedValue({ data: { path: row.storage_path }, error: null });
    mocks.remove.mockResolvedValue({ data: [], error: null });
    mockInsert({ data: null, error: new Error("insert failed") });

    await expect(saveAudioRecording({ userId, blob, durationSeconds: 1 })).rejects.toMatchObject({
      code: "metadata",
    });
    expect(mocks.remove).toHaveBeenCalledWith([row.storage_path]);
  });

  it("reports cleanup failure when metadata insertion and cleanup both fail", async () => {
    mocks.upload.mockResolvedValue({ data: { path: row.storage_path }, error: null });
    mocks.remove.mockResolvedValue({ data: null, error: new Error("remove failed") });
    mockInsert({ data: null, error: new Error("insert failed") });

    await expect(saveAudioRecording({ userId, blob, durationSeconds: 1 })).rejects.toMatchObject({
      code: "cleanup",
    });
  });

  it("creates a short-lived signed URL for playback", async () => {
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.invalid/signed-audio" },
      error: null,
    });

    await expect(getAudioRecordingUrl(recording)).resolves.toBe(
      "https://example.invalid/signed-audio",
    );
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(row.storage_path, 60);
  });

  it("deletes the object and metadata together on success", async () => {
    mocks.download.mockResolvedValue({ data: blob, error: null });
    mocks.remove.mockResolvedValue({ data: [], error: null });
    mockDelete({ data: [{ id: recordingId }], error: null });

    await expect(deleteAudioRecording(recording)).resolves.toBeUndefined();
    expect(mocks.remove).toHaveBeenCalledWith([row.storage_path]);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("restores the audio object when metadata deletion fails", async () => {
    mocks.download.mockResolvedValue({ data: blob, error: null });
    mocks.remove.mockResolvedValue({ data: [], error: null });
    mocks.upload.mockResolvedValue({ data: { path: row.storage_path }, error: null });
    mockDelete({ data: null, error: new Error("delete failed") });

    await expect(deleteAudioRecording(recording)).rejects.toMatchObject({ code: "delete" });
    expect(mocks.upload).toHaveBeenCalledWith(row.storage_path, blob, {
      contentType: "audio/webm",
      upsert: false,
    });
  });

  it("reports when both metadata deletion and restoration fail", async () => {
    mocks.download.mockResolvedValue({ data: blob, error: null });
    mocks.remove.mockResolvedValue({ data: [], error: null });
    mocks.upload.mockResolvedValue({ data: null, error: new Error("restore failed") });
    mockDelete({ data: null, error: new Error("delete failed") });

    await expect(deleteAudioRecording(recording)).rejects.toMatchObject({ code: "cleanup" });
  });
});
