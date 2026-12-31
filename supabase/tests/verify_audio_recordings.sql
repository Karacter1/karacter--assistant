DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS schema
      ON schema.oid = relation.relnamespace
    WHERE schema.nspname = 'public'
      AND relation.relname = 'audio_recordings'
      AND relation.relkind = 'r'
      AND relation.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Missing audio_recordings table or row-level security is disabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.buckets
    WHERE id = 'voice-recordings'
      AND "public" = false
      AND file_size_limit = 26214400
      AND allowed_mime_types = ARRAY[
        'audio/webm', 'audio/ogg', 'audio/mp4',
        'audio/mpeg', 'audio/wav', 'audio/aac'
      ]
  ) THEN
    RAISE EXCEPTION 'voice-recordings bucket configuration does not match the audio contract';
  END IF;

  IF (
    SELECT count(*)
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'audio_recordings'
  ) <> 3 THEN
    RAISE EXCEPTION 'Unexpected audio_recordings policy count';
  END IF;

  IF (
    SELECT count(*)
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname IN (
        'voice_recordings_owner_select',
        'voice_recordings_owner_insert',
        'voice_recordings_owner_delete'
      )
  ) <> 3 THEN
    RAISE EXCEPTION 'Unexpected voice-recordings Storage policy count';
  END IF;

  IF pg_catalog.has_table_privilege(
    'authenticated', 'public.audio_recordings', 'INSERT'
  ) OR pg_catalog.has_column_privilege(
    'authenticated', 'public.audio_recordings', 'storage_bucket', 'INSERT'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can bypass the audio bucket default';
  END IF;

  IF NOT pg_catalog.has_column_privilege(
    'authenticated', 'public.audio_recordings', 'storage_path', 'INSERT'
  ) THEN
    RAISE EXCEPTION 'Authenticated users lack the audio storage_path insert grant';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'audio_recordings'
      AND indexname = 'audio_recordings_conversation_owner_idx'
  ) THEN
    RAISE EXCEPTION 'Missing audio recording conversation-owner index';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'messages'
      AND indexname = 'messages_conversation_owner_idx'
  ) THEN
    RAISE EXCEPTION 'Missing message conversation-owner index';
  END IF;
END;
$verify$;
