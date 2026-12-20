# KARACTER authentication, data, and usage

## Current status

The app supports Supabase email magic-link signup/sign-in. Its text server function and live voice relay validate the Supabase access token before requesting AI Gateway work. The app does not currently persist conversations, captions, preferences, or usage.

The base multi-user schema is defined in [`supabase/migrations/20261219232200_multi_user_application_schema.sql`](../supabase/migrations/20261219232200_multi_user_application_schema.sql); you reported that migration applied successfully. Supabase Auth itself does not require these application tables.

Production use still requires operator configuration and verification of Supabase URL/key environment variables, email delivery, Auth redirect allowlists, and Vercel settings. The live voice relay also needs separate Vercel runtime compatibility work.

## Authentication

- Users can create accounts and sign in by email magic link (`shouldCreateUser: true`).
- The browser uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The server validates tokens using `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Never use a service-role key in the browser.
- Configure the Supabase Auth email provider and allow the local and production app URLs as redirects.
- Client route gating is UX only. New server functions must independently require and validate the user's token.

## Multi-user schema

The migration replaces the former single-owner proposal. It creates:

| Table                | Purpose and access                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`           | One row per Auth identity, created by an Auth-user trigger; a user can read their own profile and update only preferences.                            |
| `conversations`      | Per-user text/voice session metadata. RLS scopes reads and writes to the authenticated user. Authenticated clients cannot write gateway usage fields. |
| `messages`           | Per-user messages. Users may append only their own `user` messages; trusted server code is responsible for assistant messages.                        |
| `connected_services` | Non-secret connection metadata. Users can read their own rows; writes are reserved for trusted server code. Never store provider credentials here.    |
| `action_audit`       | Per-user audit records. Users can read their own rows; writes are reserved for trusted server code.                                                   |
| `assistant_tasks`    | Per-user task tracking. Users can manage only their own task title, details, and status.                                                              |

There is no `user_roles` or `is_owner()` mechanism: every authenticated user owns their own rows via `auth.uid()`. Grants are restricted alongside row-level security, and the migration revokes table privileges from `anon` and `PUBLIC`. Review default/schema grants against the target project's settings before deployment.

The schema is not yet wired to the UI, so applying it alone will not make data persistent. Before using these tables, implement and test the corresponding reads/writes, retention/deletion behavior, and server-side writes. The audit and service tables intentionally have no client write path; assistant messages and trusted metadata writes will need a server-only service-role client or a narrowly granted secure database function.

The migration uses PostgreSQL 15+ syntax for the audit/conversation composite foreign key. Confirm the target database version before applying it.

## First feature: assistant task tracking

The initial task feature is deliberately limited to recording and tracking tasks. Its schema is in [`supabase/migrations/20261220031300_assistant_tasks.sql`](../supabase/migrations/20261220031300_assistant_tasks.sql). Each row belongs to the authenticated user and supports a title, optional details, and these states: `queued`, `in_progress`, `blocked`, `completed`, and `cancelled`. `updated_at` is maintained by a database trigger.

This schema does **not** make KARACTER execute work or produce a report. It excludes due dates, schedules, reminders, task history, and generated report fields; those need separate behavior and schema decisions. It is not yet connected to server functions or the UI, and it has not been applied to Supabase.

## AI Gateway limits, tokens, and credits

What the current code does:

- Calls the Lovable AI Gateway server-side with `openai/gpt-6-astra` for text and delegated voice reasoning, and `openai/gpt-live-1.1` for live voice.
- Requires a signed-in Supabase session for the text and voice gateway paths. Authentication is not a usage quota.
- Limits text requests to 12 messages, each at most 1,600 characters. This is a character bound, **not** a token budget. The request does not set an explicit output-token cap or a per-user request quota.
- Displays live voice usage in seconds when reported by the gateway, applying a 15-second minimum for the UI's “billable voice” display. That value is browser state only; it is not saved or used to enforce or charge a user's allowance.
- Logs safe gateway error metadata. It does not keep a per-user token/credit ledger or reconcile charges.

The AI Gateway SDK documents default generation retry behavior of up to two retries within a 10-second retry-wait budget, limited to the gateway's native pre-upstream rate-limit rejection and replayable requests. This is retry behavior, not a KARACTER quota. Live sessions do not have SDK retry settings. Actual account credits, provider costs, model pricing, and gateway rate-limit thresholds are controlled outside this repository; check the relevant Lovable AI Gateway/account dashboard and provider terms for authoritative values.

**Practical conclusion:** the app currently has no explicit per-user rate limiting, token budgeting, or credit enforcement. Authentication prevents anonymous use of these two paths, but any signed-in user can request gateway work subject to upstream limits. If user quotas or charge reporting are required, add server-enforced request throttling and an append-only usage ledger populated only from trusted gateway usage data. Do not treat client-reported values or the voice UI timer as authoritative billing data. The current integration does not expose a verified text-token/credit accounting path to this app, so token/credit quotas should not be implemented from estimates.

## Before applying the task-tracking migration

1. Review the task migration and target Supabase project's grants, PostgreSQL version, Auth setup, and backup/rollback plan.
2. Apply the task migration through the reviewed Supabase migration workflow; the base multi-user migration was reported as already applied. Do not execute the old owner-only SQL or bootstrap an owner role.
3. Verify RLS is enabled on all six tables and test two distinct authenticated users: each must be unable to read or alter the other's rows.
4. Verify `anon`/`PUBLIC` cannot access the tables; test that clients cannot write assistant messages, gateway usage, connected-service state, or audit outcomes. For `assistant_tasks`, verify users cannot set or change `user_id`.
5. Implement persistence and deletion/retention behavior in the application before presenting data as saved.

## Manual GitHub Actions workflow

The [Supabase migrations workflow](../.github/workflows/supabase-migrations.yml) is started manually from the repository's default branch under **Actions → Supabase migrations → Run workflow**. It defaults to a remote connection check and migration dry-run. To apply, choose `apply` and enter `APPLY:<project-ref>`; the job pushes pending migrations, checks RLS/policy counts and anonymous table access, then reports migration history and outcome in the Actions run summary. Failures are reported as failed workflow steps.

Configure a GitHub Actions environment named `supabase-production` and add these environment secrets (or repository/org Actions secrets with the same names):

- `SUPABASE_ACCESS_TOKEN`: a user-scoped Supabase personal access token accepted by the CLI. The post-migration SQL verification requires database-read capability; project-scoped or organization-scoped tokens are not accepted by `supabase login`.
- `SUPABASE_DB_PASSWORD`: the target project's database password.
- `SUPABASE_PROJECT_ID`: target project reference. The workflow rejects it unless it matches `supabase/config.toml`.

For production, configure required reviewers on the environment. The workflow never reads Codespaces secrets: GitHub Actions cannot access Codespaces-only secrets. If credentials currently exist only as Codespaces secrets, copy them into the protected GitHub environment through GitHub's secret settings. A Supabase publishable/anon key or service-role key is not a substitute for the CLI access token and database password. Never put secrets in workflow YAML, repository files, or run inputs.
