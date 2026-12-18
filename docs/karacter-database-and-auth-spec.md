# KARACTER database and authentication specification

> **Current decision supersedes the owner-only design below:** KARACTER allows multiple users to register/sign in by email magic link and does not store profile preferences. Do not apply the one-owner role/bootstrap SQL in this document as-is. Authentication uses the built-in Auth user records and needs no application `profiles` table or custom schema migration. Any future user-owned application rows must reference the authenticated user's ID and be isolated with row-level policies. Until persistence is separately implemented, conversations and captions remain temporary browser state.

**Status:** Lovable Cloud is connected. The original owner-only schema proposal below is historical reference only and has **not** been applied. The app now uses Auth-only accounts; no custom database schema is needed for sign-in, and user content is not persisted.

**Target:** one owner account, passwordless email magic-link sign-in, and owner data that remains available across authenticated sessions. SQL targets PostgreSQL 15+ as used by the managed database.

## 1. Product and runtime audit

The current console is a working voice/text interface, but its user data is temporary:

| Area | Current behavior | Database direction |
| --- | --- | --- |
| Text conversation | `textHistory` is React state and is capped at 12 messages for model context. It disappears on refresh. | Store completed user and assistant messages under a conversation; load history only for the signed-in owner. |
| Voice captions | Transcript deltas are accumulated in browser state. They are not written to storage; incomplete utterances may be visible. | Persist completed transcript segments only. Do not store microphone audio. |
| Voice choice | `vesper` or `marin` is a browser default and resets on refresh. | Store the selected voice on the owner's profile. |
| Suggestions | The opt-in switch is browser state and resets on refresh. | Store the opt-in preference; default it to off. |
| Voice usage | Usage and the 15-second minimum display are local session state. | Store verified gateway-reported usage, not a client-calculated charge. No billing ledger is implied. |
| Connected apps/devices | The screen truthfully reports zero connections; no provider is implemented. | Keep an empty metadata table ready for a future, explicitly selected integration. Never store provider secrets there. |
| Action transparency | No external action is currently executed or audited. | Reserve a server-written, append-only audit table for future verified proposals and actions. Do not create fake rows. |
| Access control | The home page, text-reply server function, and live relay do not yet enforce a single-owner session. | Add an owner-only app gate and authenticate every server operation before it can consume gateway usage or read/write owner data. |

Cloud registration added the generated auth-token middleware for server functions. That middleware attaches a session token; it does not, by itself, protect each server function or the WebSocket voice relay. The live relay's origin check is not a user identity check. Do not treat enabling Cloud or adding database RLS as a substitute for protecting those entry points.

## 2. Security and ownership model

- **One owner only.** The `public.user_roles` table is the authority for the `owner` role. A partial unique index makes it impossible to assign that role to two accounts. There is no `is_owner` column on the profile and no role derived from editable user metadata.
- **No “first signup wins.”** The first public signup must never become owner automatically. Create/invite the intended account through Cloud user management, then assign its verified Auth user UUID once using the bootstrap statement below. Unknown accounts get no owner access.
- **Magic links, not passwords.** Permit only the intended existing account to request an email link. The app should use `signInWithOtp` with `shouldCreateUser: false`, and the Cloud email provider and same-origin redirect URLs must be configured before this can work. Do not enable public self-registration or automatic email confirmation as a shortcut.
- **Stable cross-session identity.** Store user-owned rows against the Auth user's UUID through `public.profiles`. Every request must be authenticated; RLS then limits rows to the same owner UUID. A signed-in session alone does not restore data—the app must also load preferences and conversations from the database.
- **Least privilege.** No public/anonymous table grants or policies. Client access is limited by both SQL grants and RLS. Provider tokens, refresh tokens, API keys, and webhook secrets never belong in profiles, connection metadata, messages, or action logs.
- **Privacy.** Conversation text and voice transcripts can contain sensitive personal data. Store text only when persistence is implemented, never raw audio. Define and communicate a retention/deletion policy before enabling transcript persistence in the UI.

The intended browser sign-in call is:

```ts
await supabase.auth.signInWithOtp({
  email,
  options: {
    emailRedirectTo: window.location.origin,
    shouldCreateUser: false,
  },
});
```

This specification does not add the sign-in screen or configure email delivery. Those are separate implementation and Cloud-auth settings. A private, app-owned sign-in screen should avoid confirming whether a particular email is registered.

## 3. Entity map

```text
auth.users
  ├── public.profiles            one row per Auth identity; preferences
  └── public.user_roles          protected role assignment; one global owner
          │
          └── owner-only access to:
              ├── public.conversations
              │     └── public.messages
              ├── public.connected_services   future, non-secret metadata only
              └── public.action_audit         future, trusted server writes only
```

`profiles` and `user_roles` are the only application tables that reference `auth.users`. Other application rows reference `public.profiles`, so deleting the Auth identity cascades through the profile to its application data.

## 4. One-time schema migration

Apply the following as a single, reviewed Lovable Database migration **only when ready to add persistence**. Each `CREATE TABLE public...` is followed immediately by its explicit grants, then RLS, then its policies. There is deliberately no `anon` grant, public policy, owner seed row, or fake connected service.

```sql
-- KARACTER core schema. Apply once through Lovable Database migrations.
-- Do not put credentials or provider tokens in these tables.

-- 1) Types
CREATE TYPE public.app_role AS ENUM ('owner');

-- 2) Owner preferences
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_voice TEXT NOT NULL DEFAULT 'vesper'
    CHECK (preferred_voice IN ('vesper', 'marin')),
  suggestions_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (preferred_voice, suggestions_enabled) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3) Roles are separate from profile data. The partial unique index below
--    enforces a single owner across the entire application.
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_roles_user_role_key UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX user_roles_single_owner_idx
  ON public.user_roles (role)
  WHERE role = 'owner';

CREATE POLICY "Users can read their own role"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- This helper checks only the currently authenticated identity; callers
-- cannot supply another user's UUID. SECURITY DEFINER avoids recursive RLS.
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS r
    WHERE r.user_id = (SELECT auth.uid())
      AND r.role = 'owner'
  );
$function$;
REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated, service_role;

CREATE POLICY "Owner can read own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

CREATE POLICY "Owner can update own preferences"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()) AND (SELECT public.is_owner()))
  WITH CHECK (id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

-- Create a profile for each Auth identity, but never assign the owner role
-- from a signup trigger. Assignment is an explicit, one-time operator action.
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

-- Backfill profiles for Auth identities that existed before this migration.
INSERT INTO public.profiles (id)
SELECT u.id
FROM auth.users AS u
ON CONFLICT (id) DO NOTHING;

-- Maintain updated_at for editable metadata.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4) Conversations. Gateway usage is server-reported only; authenticated
--    clients cannot insert or update duration/usage columns.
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
GRANT SELECT, DELETE ON public.conversations TO authenticated;
GRANT INSERT (session_type, voice_id) ON public.conversations TO authenticated;
GRANT UPDATE (status, ended_at) ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE INDEX conversations_user_started_idx
  ON public.conversations (user_id, started_at DESC);

CREATE POLICY "Owner can read own conversations"
  ON public.conversations
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

CREATE POLICY "Owner can create own conversations"
  ON public.conversations
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

CREATE POLICY "Owner can update own conversation status"
  ON public.conversations
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

CREATE POLICY "Owner can delete own conversations"
  ON public.conversations
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

-- 5) Messages. The client may append only the owner's user messages.
--    Assistant messages must be written by a trusted server operation.
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL CHECK (speaker IN ('user', 'assistant')),
  source TEXT NOT NULL CHECK (source IN ('voice', 'text')),
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 20000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT messages_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.conversations (id, user_id)
    ON DELETE CASCADE
);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX messages_user_created_idx
  ON public.messages (user_id, created_at DESC);
CREATE INDEX messages_conversation_created_idx
  ON public.messages (conversation_id, created_at, id);

CREATE POLICY "Owner can read own messages"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

CREATE POLICY "Owner can append own user messages"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND speaker = 'user'
    AND (SELECT public.is_owner())
  );

-- 6) Connection metadata only. Tokens, keys and credentials are intentionally
--    excluded. Only trusted server code may create or change a connection.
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
GRANT SELECT ON public.connected_services TO authenticated;
GRANT ALL ON public.connected_services TO service_role;
ALTER TABLE public.connected_services ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can read own connected service metadata"
  ON public.connected_services
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));

CREATE INDEX connected_services_user_idx
  ON public.connected_services (user_id);

CREATE TRIGGER connected_services_set_updated_at
  BEFORE UPDATE ON public.connected_services
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7) Append-only action audit. Writes are reserved for trusted server code;
--    authenticated clients can read only their own rows. Do not log secrets.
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
GRANT SELECT ON public.action_audit TO authenticated;
GRANT ALL ON public.action_audit TO service_role;
ALTER TABLE public.action_audit ENABLE ROW LEVEL SECURITY;

CREATE INDEX action_audit_user_created_idx
  ON public.action_audit (user_id, created_at DESC);
CREATE INDEX action_audit_conversation_user_idx
  ON public.action_audit (conversation_id, user_id)
  WHERE conversation_id IS NOT NULL;

CREATE POLICY "Owner can read own action audit"
  ON public.action_audit
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_owner()));
```

### Migration notes

1. The schema deliberately creates a profile for each Auth identity, but the signup trigger **never** grants ownership. An unauthorized account may have an empty profile; it cannot pass `public.is_owner()` and receives no application data.
2. The SQL has no owner UUID because none was provided and it must not guess. After the intended owner exists in Cloud Auth, obtain that account's UUID from Cloud user management and run this once in the managed SQL/migration workflow:

   ```sql
   INSERT INTO public.user_roles (user_id, role)
   VALUES ('<replace-with-the-verified-owner-auth-uuid>'::uuid, 'owner');
   ```

   The one-owner index rejects a second owner. Never expose a role-promotion operation to the browser.
3. There are no seed rows for conversations, messages, connections, or actions. A connected-service row is created only after a real provider has been chosen and its server-side connection succeeds.
4. The table grants are intentionally narrower than `GRANT ALL` for authenticated users. In particular, client code cannot forge assistant replies, gateway usage, verified service state, or action outcomes. `service_role` is strictly server-only and bypasses RLS; it must never be imported into browser-reachable code.
5. Deleting a conversation cascades its messages. Audit entries keep their owner and are detached from a deleted conversation. Deleting the Auth identity cascades through `profiles` and removes that owner's application data.
6. If the deployed PostgreSQL version is below 15, replace the `ON DELETE SET NULL (conversation_id)` composite-FK action with a compatible explicit server-side delete/retention design before applying the migration.

## 5. Safe owner verification queries

Run these through the managed database query tool after the migration and owner bootstrap. They check that RLS is enabled, the owner role is unique, and no anonymous role was granted table access:

```sql
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'profiles', 'user_roles', 'conversations', 'messages',
    'connected_services', 'action_audit'
  )
ORDER BY c.relname;

SELECT role, count(*) AS assigned_count
FROM public.user_roles
GROUP BY role;

SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'user_roles', 'conversations', 'messages',
    'connected_services', 'action_audit'
  )
  AND grantee = 'anon'
ORDER BY table_name, privilege_type;
```

Expected: all six tables report `rls_enabled = true`; the owner count is exactly one after bootstrap; the anonymous-grant query returns no rows. Also test a real signed-in owner read/write from the UI and confirm a non-owner session is denied before enabling persistence in production.

## 6. Required application work before data is live

This specification alone does not change the app's behavior. Before claiming persistence or secure single-owner access:

1. Add a passwordless sign-in screen and a protected app entry. Configure Cloud email magic links, disable public self-registration, register only the owner's redirect URLs, and bootstrap exactly one owner role.
2. Protect each data server function with the generated authenticated middleware and server-side user validation; never trust a user UUID supplied by the browser. The current text-reply function is not yet owner-gated.
3. Authenticate the WebSocket voice relay before it calls the AI gateway. Browser WebSockets cannot set arbitrary authorization headers; use a short-lived, verified relay credential or an equivalent same-origin session mechanism. The existing origin check is not authentication.
4. Load and save owner preferences, completed text exchanges, completed voice transcript segments, and finalized gateway usage. Never persist streaming deltas as separate complete messages, and never trust client-reported usage as authoritative.
5. Keep connection setup and action-audit writes server-only. Add a specific provider only after the owner chooses one; obtain explicit permission before actions and record success only after the provider confirms it.
6. Add tests for owner isolation, the one-owner invariant, magic-link sign-in without public account creation, and denied unauthenticated gateway access. Run an end-to-end signed-in flow; a signed-out empty screen is not sufficient verification.

## 7. Current implementation boundary

Completed in this request: Lovable Cloud connection and this database/auth specification. Not completed: applying the SQL, configuring email delivery or Auth sign-in, creating an owner account, adding sign-in screens, migrating app state to persistent storage, or protecting the billable AI endpoints. Those steps should be applied and verified together before presenting KARACTER as a private persistent assistant.