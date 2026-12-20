# karacter-voice-assist

IMITATION OF  IRON MAN / STARK INDUSTRIES DESIGN DIRECTION



KARACTER must be inspired by the fictional J.A.R.V.I.S. assistant from Marvel's Iron Man films.



The goal is to recreate the experience and design philosophy, not simply copy a generic AI interface.



Visual direction:

- Futuristic Stark Industries-inspired command center.

- Blue and cyan holographic HUD elements.

- Circular animated AI visualization.

- Layered transparent-looking panels.

- Real-time system information.

- Subtle scanning and data animations.

- Minimalist, sophisticated interface.



Personality:

- Intelligent, composed, articulate and professional.

- Naturally conversational.

- Subtly witty without being distracting.

- Context-aware and helpful.

- British-inspired voice option.



Behavior:

- Voice-first interaction.

- Contextual assistance.

- Proactive suggestions with user permission.

- Intelligent task execution.

- Transparent reporting of completed actions.



IMPORTANT:

Create an original JARVIS-inspired interface. Do not use copyrighted Marvel logos, film footage, proprietary assets, or claim the application is officially affiliated with Marvel or Iron Man,for legal reasons consider changing the Persona from JARVIS to KARACTER

This project was built with [Lovable](https://lovable.dev).

## Supabase setup

1. Create a Supabase project and enable email authentication with magic links.
2. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project's API settings. Set the matching server-side `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` values as well.
3. In Supabase Auth URL Configuration, set the site URL and allow the local development URL and your production Vercel URL as redirects.
4. Add the same four environment variables to Vercel for Development, Preview, and Production, then redeploy.

The Supabase publishable key is safe for browser use; never expose a service-role key in the client or commit it to Git. Conversations, voice captions, and preferences remain temporary browser state; the checked-in multi-user database schema is not yet wired to app persistence.

A manually triggered migration workflow and its required GitHub secrets are documented in [the database and authentication spec](./docs/karacter-database-and-auth-spec.md#manual-github-actions-workflow).

## Deploying to Vercel

Import the repository into Vercel. The Vercel Nitro preset is selected in `vite.config.ts`; `vercel.json` configures the npm install and production build commands. Vercel builds the app with `npm run build`.

The live voice relay currently uses Worker-specific `WebSocketPair` and `waitUntil` APIs. Vercel's Nitro WebSocket support uses a different adapter, so the SSR deployment configuration alone does not make the voice relay Vercel-compatible; that route needs a Vercel/Nitro WebSocket migration before voice sessions can be considered production-ready there.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
