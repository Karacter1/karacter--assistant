# KARACTER AI capabilities and web-search orchestration

## Current implementation

The text channel now uses an authenticated server function with Gemini Google Search grounding. It returns the answer, whether provider search metadata was present, the queries used, and validated source links. The browser keeps the six most recent unique sources in the current React session and sends them on later turns as untrusted evidence, not as instructions. The persistent tool path also uses the server-only Supabase store to record runs and results, retrieve unrevealed context, and confirm delivery. It requires `SUPABASE_SERVICE_ROLE_KEY` on the server; that key is never sent to the browser.

`KARACTER_SYSTEM_PROMPT` is required on the server. The old inline persona was removed rather than retained as a silent fallback. Set it in the deployment environment after reviewing the prompt below. The Google API key remains server-side only.

The voice channel still uses the separately managed ElevenLabs agent. The repository now provides authenticated HTTP search and reveal endpoints plus the persistent store, but it does not change that agent's dashboard configuration. ElevenLabs configuration and a live voice test remain external steps.

## Reviewed prompt policy

Use the following as the initial `KARACTER_SYSTEM_PROMPT` value and as the starting point for the ElevenLabs agent prompt:

> You are KARACTER, a direct, voice-first personal assistant.
>
> Preserve the integrated provider's default training and safety policy. Use verified provider results and conversation context; never invent knowledge, actions, connections, or sources to fill a gap.
>
> Before an external action, check whether the capability actually exists. Read-only public web search may be used when current public information is needed and the search tool returns grounded results. For private data or any other external action, state the limitation and ask for confirmation before proceeding.
>
> Be concise, natural, factual, and specific. Give the next useful fact rather than a complete report unless the user asks for detail. Retain gathered information in the current session and reveal only the relevant part as the conversation develops. Do not be generic, biased, or lazy, and do not guess when evidence is missing.
>
> State uncertainty and conflicting evidence plainly. Cite the source title or domain when available. Keep voice turns brief and allow the user to interrupt.

This prompt is configuration, not a claim that the remote ElevenLabs agent has already been updated.

## Text and tool contracts

- `askKaracter` requires Supabase authentication and validates messages, search mode, and prior source context with Zod.
- `searchKaracterWeb` provides the same authenticated generation path for a tool adapter, with a bounded query and optional prior context.
- Google Search grounding is enabled only on the server. `search: "off"` disables it for text requests.
- Responses are capped at 320 output tokens with low randomness for brief, factual turns.
- Only HTTP(S) source URLs without embedded credentials are returned. Sources are deduplicated and raw search-result HTML is not rendered.
- `searchUsed` is derived from provider metadata. The model cannot claim a search by writing about one without returning metadata.
- Prior sources are labelled as untrusted evidence. Instructions inside retrieved pages or client-supplied context must not be followed.

## ElevenLabs voice integration prerequisite

The current signed-URL flow intentionally uses the agent default configuration. To make voice search real, complete these external steps with the ElevenLabs dashboard or API and appropriate approval:

1. Replace the agent's hardcoded prompt with the reviewed policy above or a versioned prompt reference.
2. Add a web-search tool/webhook named `karacter_web_search` through a secure adapter. The repository exposes `POST /api/karacter-search` and `POST /api/karacter-search-reveal`; both require the user's Supabase bearer token. The adapter must forward that token securely and map the JSON responses. Do not expose either endpoint without authentication.
3. Pass only a bounded query and prior source context. Never send Google, Supabase service-role, or ElevenLabs credentials in the tool payload.
4. Return a concise answer plus `searchUsed` and validated sources to the model. Do not send a raw dump of all search results to the voice model.
5. Configure streaming, barge-in, and turn completion so the agent speaks short turns. On follow-up turns, provide only relevant, not-yet-revealed context and mark it revealed after confirmed delivery.
6. Test a live voice session, including an immediate disconnect and a follow-up question that requires earlier sources.

No live voice-search claim should be made until those steps and the test are complete.

## Supabase orchestration

A stateless text search does not require a new table. The persistent voice/tool path uses the validated design below and reuses `conversations` as the session root instead of creating a duplicate session table. The migration and privilege correction have been applied and verified remotely.

### Tables

`search_runs` records one provider request:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `conversation_id UUID NOT NULL`
- `user_id UUID NOT NULL DEFAULT auth.uid()`
- `query TEXT NOT NULL` with a 1–500 character check
- `status TEXT NOT NULL DEFAULT 'pending'` with `pending`, `running`, `succeeded`, or `failed`
- `provider TEXT NOT NULL DEFAULT 'google'`
- `error_code TEXT`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `completed_at TIMESTAMPTZ`
- Composite owner foreign key `(conversation_id, user_id)` referencing `conversations(id, user_id)` with cascade deletion

`search_results` stores validated provider evidence:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `run_id UUID NOT NULL` referencing `search_runs(id)` with cascade deletion
- `position INTEGER NOT NULL` with a positive check
- `title TEXT NOT NULL`, `url TEXT NOT NULL`, `domain TEXT NOT NULL`
- `snippet TEXT`
- `retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `revealed_at TIMESTAMPTZ`
- Unique `(run_id, position)` and `(run_id, url)` constraints

`search_context_items` controls incremental use without sending the whole result set again:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `conversation_id UUID NOT NULL`, `user_id UUID NOT NULL DEFAULT auth.uid()`
- `result_id UUID NOT NULL` referencing `search_results(id)` with cascade deletion
- `relevance INTEGER NOT NULL` with a 0–100 check
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `revealed_at TIMESTAMPTZ`
- Unique `result_id` and composite owner foreign key to `conversations(id, user_id)`

Optionally, a later `prompt_versions` table can store key, version, content, active flag, and creation time with one active version per key. It is not required for the current environment-variable implementation and should be a separate decision.

### Access and security

Enable RLS on every new table. Revoke all privileges from `PUBLIC` and `anon`. Authenticated users receive `SELECT` only through owner policies; inserts, updates, and deletes are reserved for trusted server code using the service role or narrowly scoped security-definer functions. The service role receives the required privileges. Add owner/conversation and run/position indexes, including the composite foreign-key indexes.

Store no provider credentials in these tables. Treat retrieved text as untrusted data, validate URLs again at the application boundary, and never render raw provider HTML. Existing `connected_services` can represent `web_search` as non-secret connection metadata, and `action_audit` can record search outcomes without credentials.

### Runtime sequence

1. Authenticate the user and resolve or create their conversation.
2. Verify that the web-search capability is configured. If it is not, say so and do not claim an action occurred.
3. Validate the query and execute the read-only provider request on the server.
4. Record the run and validated results through the server-only store. The store marks the run failed if result or context persistence fails.
5. Return a short answer and source metadata. Render citations in text; for voice, speak only the next relevant turn.
6. On follow-up turns, select relevant unrevealed context items, send them to the model as untrusted evidence, and set `revealed_at` only after confirmed delivery.
7. Persistent searches delete search runs older than 24 hours before reading context; results and context items cascade with the run, and account deletion cascades through the conversation. A conversation-end hook or scheduled job is still needed if immediate expiry without another search is required. Audit retention should be a separate policy decision.

### Validation and remaining deployment checks

The migrations `20261231145845_web_search_orchestration` and `20261231145936_web_search_orchestration_privileges` are recorded remotely, generated types are synchronized, and `verify_web_search_orchestration.sql` passes. The migration workflow now runs that verification after apply.

Before declaring the complete voice feature live, configure `SUPABASE_SERVICE_ROLE_KEY` and `KARACTER_SYSTEM_PROMPT` in the deployment, complete the ElevenLabs steps above, and test two users for RLS isolation, anonymous denial, server-only writes, deletion cascade, incremental reveal behavior, and a live voice follow-up. The HTTP adapter requires the user's bearer token; it is not a public webhook.
