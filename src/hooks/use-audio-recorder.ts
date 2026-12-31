import { useCallback, useEffect, useRef, useState } from "react";

import type { AudioRecorderStatus, RecordedAudio } from "@/lib/audio-recordings";

const RECORDER_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/wav",
] as const;

function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

function getRecordingError(error: unknown): string {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return "Microphone permission was denied. Allow microphone access and try again.";
    }
    if (error.name === "NotFoundError") return "No microphone was found.";
  }
  return "Could not start audio recording. Check your browser and microphone settings.";
}

export function useAudioRecorder() {
  const [status, setStatus] = useState<AudioRecorderStatus>("idle");
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const startingRef = useRef(false);
  const discardOnStopRef = useRef(false);

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    if (mountedRef.current) setRecordedAudio(null);
  }, []);

  const releaseRecorder = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        try {
          recorder.stop();
        } catch {
          releaseRecorder();
        }
      }
      releaseRecorder();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [releaseRecorder]);

  const startRecording = useCallback(async () => {
    const activeRecorder = recorderRef.current;
    if (startingRef.current || (activeRecorder && activeRecorder.state !== "inactive")) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Audio recording is not supported in this browser.");
      return;
    }

    startingRef.current = true;
    setStatus("starting");
    setError(null);
    clearPreview();
    releaseRecorder();
    discardOnStopRef.current = false;
    let stream: MediaStream | null = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stopStream(stream);
        return;
      }

      const mimeType =
        typeof MediaRecorder.isTypeSupported === "function"
          ? RECORDER_MIME_TYPES.find((candidate) => MediaRecorder.isTypeSupported(candidate))
          : undefined;
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      streamRef.current = stream;
      chunksRef.current = [];
      startedAtRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (recorderRef.current !== recorder) return;
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (recorderRef.current !== recorder) return;
        discardOnStopRef.current = true;
        releaseRecorder();
        if (mountedRef.current) {
          setStatus("idle");
          setError("The audio recorder stopped unexpectedly. Please try again.");
        }
      };
      recorder.onstop = () => {
        if (recorderRef.current !== recorder) return;
        const shouldDiscard = discardOnStopRef.current;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        const durationSeconds = Math.max(0, (Date.now() - startedAtRef.current) / 1000);
        releaseRecorder();
        discardOnStopRef.current = false;
        if (!mountedRef.current) return;
        setStatus("idle");

        if (shouldDiscard) return;
        if (blob.size === 0) {
          setError("No audio was captured. Please try recording again.");
          return;
        }

        try {
          const previewUrl = URL.createObjectURL(blob);
          previewUrlRef.current = previewUrl;
          setRecordedAudio({ blob, previewUrl, durationSeconds });
        } catch {
          setError("Could not prepare the recording preview. Please try again.");
        }
      };

      recorder.start();
      setStatus("recording");
    } catch (caughtError) {
      stopStream(stream);
      releaseRecorder();
      if (mountedRef.current) {
        setStatus("idle");
        setError(getRecordingError(caughtError));
      }
    } finally {
      startingRef.current = false;
    }
  }, [clearPreview, releaseRecorder]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    try {
      setStatus("processing");
      recorder.stop();
    } catch {
      releaseRecorder();
      setStatus("idle");
      setError("Could not stop the recording. Please try again.");
    }
  }, [releaseRecorder]);

  const cancelRecording = useCallback(() => {
    const recorder = recorderRef.current;
    discardOnStopRef.current = true;
    if (recorder && recorder.state !== "inactive") {
      try {
        setStatus("processing");
        recorder.stop();
        return;
      } catch {
        releaseRecorder();
      }
    }
    releaseRecorder();
    setStatus("idle");
  }, [releaseRecorder]);

  const discardRecording = useCallback(() => {
    discardOnStopRef.current = true;
    clearPreview();
    setError(null);
  }, [clearPreview]);

  const clearError = useCallback(() => setError(null), []);

  return {
    status,
    recordedAudio,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
    discardRecording,
    clearError,
  };
}
