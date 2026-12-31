INSERT INTO storage.buckets (id, name, "public", file_size_limit, allowed_mime_types)
VALUES (
  'voice-recordings',
  'voice-recordings',
  false,
  26214400,
  ARRAY[
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/mpeg',
    'audio/wav',
    'audio/aac'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  "public" = EXCLUDED."public",
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE TABLE IF NOT EXISTS public.audio_recordings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  conversation_id UUID,
  storage_bucket TEXT NOT NULL DEFAULT 'voice-recordings',
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  duration_seconds NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT audio_recordings_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE,
  CONSTRAINT audio_recordings_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.conversations(id, user_id)
    ON DELETE SET NULL (conversation_id),
  CONSTRAINT audio_recordings_bucket_check
    CHECK (storage_bucket = 'voice-recordings'),
  CONSTRAINT audio_recordings_size_check
    CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  CONSTRAINT audio_recordings_duration_check
    CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  CONSTRAINT audio_recordings_mime_type_check
    CHECK (
      mime_type = lower(btrim(mime_type))
      AND mime_type IN (
        'audio/webm', 'audio/ogg', 'audio/mp4',
        'audio/mpeg', 'audio/wav', 'audio/aac'
      )
    ),
  CONSTRAINT audio_recordings_user_path_prefix_check
    CHECK (
      left(storage_path, length(user_id::text) + 1) = user_id::text || '/'
    ),
  CONSTRAINT audio_recordings_path_matches_id_and_mime_check
    CHECK (
      storage_path = (
        user_id::text || '/' || id::text ||
        CASE mime_type
          WHEN 'audio/webm' THEN '.webm'
          WHEN 'audio/ogg' THEN '.ogg'
          WHEN 'audio/mp4' THEN '.m4a'
          WHEN 'audio/mpeg' THEN '.mp3'
          WHEN 'audio/wav' THEN '.wav'
          WHEN 'audio/aac' THEN '.aac'
          ELSE NULL
        END
      )
    ),
  CONSTRAINT audio_recordings_storage_location_unique
    UNIQUE (storage_bucket, storage_path)
);

ALTER TABLE public.audio_recordings
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN user_id SET DEFAULT auth.uid(),
  ALTER COLUMN storage_bucket SET DEFAULT 'voice-recordings',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN id SET NOT NULL,
  ALTER COLUMN user_id SET NOT NULL,
  ALTER COLUMN storage_bucket SET NOT NULL,
  ALTER COLUMN storage_path SET NOT NULL,
  ALTER COLUMN mime_type SET NOT NULL,
  ALTER COLUMN size_bytes SET NOT NULL,
  ALTER COLUMN created_at SET NOT NULL;

ALTER TABLE public.audio_recordings
  DROP CONSTRAINT IF EXISTS audio_recordings_mime_type_check;

ALTER TABLE public.audio_recordings
  ADD CONSTRAINT audio_recordings_mime_type_check
  CHECK (
    mime_type = lower(btrim(mime_type))
    AND mime_type IN (
      'audio/webm', 'audio/ogg', 'audio/mp4',
      'audio/mpeg', 'audio/wav', 'audio/aac'
    )
  );

ALTER TABLE public.audio_recordings
  DROP CONSTRAINT IF EXISTS audio_recordings_path_matches_id_and_mime_check;

ALTER TABLE public.audio_recordings
  ADD CONSTRAINT audio_recordings_path_matches_id_and_mime_check
  CHECK (
    storage_path = (
      user_id::text || '/' || id::text ||
      CASE mime_type
        WHEN 'audio/webm' THEN '.webm'
        WHEN 'audio/ogg' THEN '.ogg'
        WHEN 'audio/mp4' THEN '.m4a'
        WHEN 'audio/mpeg' THEN '.mp3'
        WHEN 'audio/wav' THEN '.wav'
        WHEN 'audio/aac' THEN '.aac'
        ELSE NULL
      END
    )
  );

REVOKE ALL ON TABLE public.audio_recordings FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.audio_recordings TO authenticated;
GRANT INSERT (
  id, conversation_id, storage_path, mime_type, size_bytes, duration_seconds
) ON public.audio_recordings TO authenticated;
GRANT ALL ON TABLE public.audio_recordings TO service_role;

ALTER TABLE public.audio_recordings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audio_recordings_owner_select ON public.audio_recordings;
CREATE POLICY audio_recordings_owner_select
  ON public.audio_recordings
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS audio_recordings_owner_insert ON public.audio_recordings;
CREATE POLICY audio_recordings_owner_insert
  ON public.audio_recordings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND storage_bucket = 'voice-recordings'
    AND left(storage_path, length((SELECT auth.uid())::text) + 1) =
      (SELECT auth.uid())::text || '/'
    AND (
      conversation_id IS NULL OR EXISTS (
        SELECT 1
        FROM public.conversations AS c
        WHERE c.id = audio_recordings.conversation_id
          AND c.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS audio_recordings_owner_delete ON public.audio_recordings;
CREATE POLICY audio_recordings_owner_delete
  ON public.audio_recordings
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS voice_recordings_owner_select ON storage.objects;
CREATE POLICY voice_recordings_owner_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'voice-recordings'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS voice_recordings_owner_insert ON storage.objects;
CREATE POLICY voice_recordings_owner_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'voice-recordings'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS voice_recordings_owner_delete ON storage.objects;
CREATE POLICY voice_recordings_owner_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'voice-recordings'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE INDEX IF NOT EXISTS audio_recordings_user_created_idx
  ON public.audio_recordings (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audio_recordings_conversation_idx
  ON public.audio_recordings (conversation_id)
  WHERE conversation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS audio_recordings_conversation_owner_idx
  ON public.audio_recordings (conversation_id, user_id)
  WHERE conversation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS messages_conversation_owner_idx
  ON public.messages (conversation_id, user_id);
