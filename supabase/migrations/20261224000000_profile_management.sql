-- Extend profiles for self-service profile management.
-- Adds an editable display name; column-level UPDATE grants are additive,
-- so users gain update permission on the new column only.

ALTER TABLE public.profiles
  ADD COLUMN full_name TEXT;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_full_name_length_check
  CHECK (full_name IS NULL OR char_length(full_name) <= 100);

GRANT UPDATE (full_name) ON public.profiles TO authenticated;
