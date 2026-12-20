-- Multi-user application data schema. Supabase Auth remains in the managed
-- auth schema; this migration adds only user-owned application tables.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_voice TEXT NOT NULL DEFAULT 'vesper'
    CHECK (preferred_voice IN ('vesper', 'marin')),
  suggestions_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (preferred_voice, suggestions_enabled) ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY "Users can update their own preferences"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER karacter_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

INSERT INTO public.profiles (id)
SELECT id FROM auth.users
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_type TEXT NOT NULL
    CHECK (session_type IN ('voice', 'text', 'hybrid')),
  voice_id TEXT NOT NULL DEFAULT 'vesper'
    CHECK (voice_id IN ('vesper', 'marin')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'aborted', 'failed', 'timed_out')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  gateway_usage_seconds INTEGER
    CHECK (gateway_usage_seconds IS NULL OR gateway_usage_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT conversations_end_after_start
    CHECK (ended_at IS NULL OR ended_at >= started_at),
  CONSTRAINT conversations_id_user_key UNIQUE (id, user_id)
);
REVOKE ALL ON TABLE public.conversations FROM PUBLIC, anon;
GRANT SELECT, DELETE ON TABLE public.conversations TO authenticated;
GRANT INSERT (session_type, voice_id) ON TABLE public.conversations TO authenticated;
GRANT UPDATE (status, ended_at) ON TABLE public.conversations TO authenticated;
GRANT ALL ON TABLE public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE INDEX conversations_user_started_idx
  ON public.conversations (user_id, started_at DESC);

CREATE POLICY "Users can read their own conversations"
  ON public.conversations
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can create their own conversations"
  ON public.conversations
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can update their own conversation status"
  ON public.conversations
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can delete their own conversations"
  ON public.conversations
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL CHECK (speaker IN ('user', 'assistant')),
  source TEXT NOT NULL CHECK (source IN ('voice', 'text')),
  content TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 20000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT messages_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.conversations (id, user_id)
    ON DELETE CASCADE
);
REVOKE ALL ON TABLE public.messages FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.messages TO authenticated;
GRANT INSERT (conversation_id, speaker, source, content) ON TABLE public.messages TO authenticated;
GRANT ALL ON TABLE public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX messages_user_created_idx
  ON public.messages (user_id, created_at DESC);
CREATE INDEX messages_conversation_created_idx
  ON public.messages (conversation_id, created_at, id);

CREATE POLICY "Users can read their own messages"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can append their own user messages"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND speaker = 'user'
  );

CREATE TABLE public.connected_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_key TEXT NOT NULL CHECK (char_length(btrim(service_key)) BETWEEN 1 AND 80),
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'connected', 'disconnected', 'error')),
  auth_type TEXT NOT NULL
    CHECK (auth_type IN ('oauth2', 'api_key', 'webhook', 'none')),
  scopes TEXT[] NOT NULL DEFAULT '{}',
  account_label TEXT,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT connected_services_user_service_key UNIQUE (user_id, service_key),
  CONSTRAINT connected_services_id_user_key UNIQUE (id, user_id)
);
REVOKE ALL ON TABLE public.connected_services FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.connected_services TO authenticated;
GRANT ALL ON TABLE public.connected_services TO service_role;
ALTER TABLE public.connected_services ENABLE ROW LEVEL SECURITY;

CREATE INDEX connected_services_user_idx
  ON public.connected_services (user_id);

CREATE POLICY "Users can read their own connected service metadata"
  ON public.connected_services
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TRIGGER connected_services_set_updated_at
  BEFORE UPDATE ON public.connected_services
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.action_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id UUID NOT NULL,
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  conversation_id UUID,
  service_key TEXT,
  event_type TEXT NOT NULL
    CHECK (event_type IN (
      'suggested', 'permission_requested', 'permission_granted',
      'permission_denied', 'executed', 'failed', 'cancelled'
    )),
  summary TEXT NOT NULL CHECK (char_length(btrim(summary)) BETWEEN 1 AND 2000),
  outcome_summary TEXT CHECK (outcome_summary IS NULL OR char_length(outcome_summary) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT action_audit_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.conversations (id, user_id)
    ON DELETE SET NULL (conversation_id)
);
REVOKE ALL ON TABLE public.action_audit FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.action_audit TO authenticated;
GRANT ALL ON TABLE public.action_audit TO service_role;
ALTER TABLE public.action_audit ENABLE ROW LEVEL SECURITY;

CREATE INDEX action_audit_user_created_idx
  ON public.action_audit (user_id, created_at DESC);
CREATE INDEX action_audit_conversation_user_idx
  ON public.action_audit (conversation_id, user_id)
  WHERE conversation_id IS NOT NULL;

CREATE POLICY "Users can read their own action audit"
  ON public.action_audit
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));
