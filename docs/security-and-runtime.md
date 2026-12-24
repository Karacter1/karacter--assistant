# KARACTER — Security & Runtime Documentation

> Living document of the security posture, runtime features, and known issues of the
> KARACTER application (TanStack Start + Vercel + Supabase + ElevenLabs).
> Last updated: 2026-12-24.

## 1. Executive summary

| Layer | Status |
| --- | --- |
| HTTPS / TLS | ✅ Active (Vercel-managed, automatic) |
| HSTS header | ✅ Active (`max-age=63072000; includeSubDomains; preload`) |
| Authentication | ✅ Supabase Auth (email + password, JWT sessions) |
| CSRF protection | ✅ Active on all server functions (`createCsrfMiddleware`) |
| Input validation | ✅ Zod schemas on every server function |
| Output sanitization | ✅ React auto-escaping; no raw HTML injection |
| Row-level security (DB) | ✅ Supabase RLS policies on all tables |
| Content-Security-Policy | ❌ Not set |
| X-Frame-Options / frame-ancestors | ❌ Not set |
| X-Content-Type-Options (nosniff) | ❌ Not set |
| Referrer-Policy | ❌ Not set |
| Permissions-Policy | ❌ Not set |
| Service workers / PWA | ❌ None registered (by design) |
| Third-party scripts / overlays | ❌ None injected (verified in production HTML) |

## 2. What the browser padlock means

The padlock in the browser address bar indicates:

- **HTTPS / TLS** — the connection to `karacter-assistant.vercel.app` is encrypted in
  transit. Vercel provisions and renews TLS certificates automatically. This is active.
- **HSTS** — the server also sends `Strict-Transport-Security`, telling browsers to
  only ever connect over HTTPS for two years. Active (verified in response headers).

The padlock does **not** indicate CSP, CSRF, or permission policies — those are separate
mechanisms documented below.

## 3. Active security features (verified)

### 3.1 Transport security
- TLS 1.2+ via Vercel edge network (automatic certificate management).
- HSTS response header present on production (verified via `curl -I`).

### 3.2 Authentication & sessions
- Supabase Auth issues JWT access + refresh tokens; tokens are stored by supabase-js in
  browser storage and auto-refreshed.
- Every server function is protected by `requireSupabaseAuth` middleware, which validates
  the bearer token against Supabase (`auth.getClaims`) and rejects invalid/expired tokens
  with `401`.
- The client attaches the token via `attachSupabaseAuth` (registered globally in
  `src/start.ts`).
- Sign-out clears the Supabase session **and** residual auth tokens from `localStorage`,
  `sessionStorage`, and CacheStorage (hardened in PR #6).

### 3.3 CSRF protection
- `createCsrfMiddleware` is registered in `src/start.ts` and applied to all `serverFn`
  requests. Cross-site requests to server functions are rejected.

### 3.4 Database security
- Supabase Row Level Security (RLS) enabled on all tables (`profiles`, `conversations`,
  `messages`, `assistant_tasks`, ...). Users can only read/update their own rows.
- Database access from the browser uses the publishable key + user JWT only; the service
  role key never leaves the server.

### 3.5 Input validation & output sanitization
- All server function inputs are validated with Zod schemas (strict shapes, length and
  count limits) before handler execution.
- React escapes all rendered output by default; no `dangerouslySetInnerHTML` with user
  content exists in the codebase.
- The custom error page (`src/lib/error-page.ts`) renders a static HTML string with no
  user input interpolation.

### 3.6 Third-party scripts & overlays
- Production HTML contains **no** third-party tracking, chat, or overlay scripts
  (verified: no Lovable, Vercel Analytics, Sentry, Intercom, etc.).
- No service worker is registered, so there is no offline/cache layer intercepting
  requests.

## 4. Security headers audit (production, verified via curl)

| Header | Set? | Notes |
| --- | --- | --- |
| Strict-Transport-Security | ✅ | Vercel default: `max-age=63072000; includeSubDomains; preload` |
| Content-Security-Policy | ❌ | Not configured anywhere |
| X-Frame-Options | ❌ | Not configured |
| X-Content-Type-Options | ❌ | Not configured |
| Referrer-Policy | ❌ | Not configured |
| Permissions-Policy | ❌ | Not configured (relevant to microphone access for voice) |

`vercel.json` currently contains only `framework`, `installCommand`, and `buildCommand` —
no `headers` block.

## 5. Current known issue — root cause

### Symptom
On Android (Chrome), pressing **Start voice** shows:

> "This site can't ask for your permission. Close any bubbles or overlays from other
> apps. Then, try again."

### Root cause — **not an application bug**
This is the **Android operating system's overlay protection** interacting with the
browser's microphone permission request:

1. The voice feature calls `getUserMedia()` (microphone access) when a session starts.
2. Android detects that **another app is drawing over the screen** (an overlay, bubble,
   chat head, screen recorder, accessibility menu, etc.).
3. For security (anti-clickjacking), Android **blocks the permission request** and shows
   the dialog above, instructing the user to close overlays.

Evidence from the reported screenshot: a circular **X overlay button** is visibly floating
above the browser toolbar — that is the third-party overlay Android is detecting.

### Why it is NOT Lovable or the app
- Production HTML contains zero Lovable or third-party overlay scripts (section 3.6).
- The app registers no service worker and renders no floating/overlay UI of its own.
- The overlay is drawn by a **separate app installed on the device**.

### How to resolve (device-side)
1. Identify the overlay app — the circular button visible over the browser.
2. Android Settings → **Apps → Special app access → Draw over other apps / Appear on
   top**, and revoke the toggle for unknown/unneeded apps.
3. Fully close the offending app, then retry **Start voice**.
4. If unsure which app it is, restart the phone (overlays usually stop) and test again
   before opening other apps.

## 6. Recommendations (not yet implemented)

Prioritized hardening, to be planned separately:

1. Add safe response headers via `vercel.json` `headers`:
   `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
   `Referrer-Policy: strict-origin-when-cross-origin`, and
   `Permissions-Policy` (e.g. `microphone=(self)` so voice keeps working while other
   features are restricted).
2. Introduce a **Content-Security-Policy** in a staged, tested manner (report-only first),
   allowing the endpoints the app actually uses (Supabase, ElevenLabs, Google Fonts).
3. Optionally add a `packageManager` field to `package.json` for explicit npm version
   pinning.

These changes are intentionally **not** applied yet — each can affect rendering or voice
behaviour and should be tested individually.
