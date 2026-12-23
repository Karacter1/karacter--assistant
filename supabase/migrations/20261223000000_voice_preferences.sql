-- Expand profile voice preferences for the ElevenLabs voice catalog.
-- Drops the legacy check constraint before updating rows, then widens the
-- allowed values and updates the default.

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_voice_check;

UPDATE public.profiles
SET preferred_voice = 'en-GB-female'
WHERE preferred_voice IN ('vesper', 'marin');

ALTER TABLE public.profiles
  ALTER COLUMN preferred_voice SET DEFAULT 'en-GB-female';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_preferred_voice_check
  CHECK (preferred_voice IN (
    'en-GB-female', 'en-GB-male',
    'en-US-female', 'en-US-male',
    'en-NG-female', 'en-NG-male',
    'pt-PT-female', 'pt-PT-male',
    'es-ES-female', 'es-ES-male'
  ));
