# KARACTER LiveKit agent

The Vercel app creates authenticated LiveKit rooms and dispatches the `karacter` agent. This worker runs separately from Vercel because voice sessions need a persistent LiveKit Agents process.

The agent uses Gemini for reasoning, LiveKit Inference for speech recognition and speech output, and a Cartesia voice served through LiveKit Inference.

## Environment

Set these variables in the agent host:

- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`
- `GOOGLE_API_KEY` from Google AI Studio

Optional settings are `GEMINI_MODEL` (defaults to `gemini-2.5-flash`) and `LIVEKIT_TTS_VOICE` (defaults to the voice ID in `agent.py`). The agent host needs its own copy of `GOOGLE_API_KEY`; Vercel environment variables are not available to LiveKit Cloud.

## Local development

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python agent.py dev
```

Set the environment variables in the shell before starting the agent. LiveKit Inference requires a LiveKit Cloud project with inference enabled.

## Deployment

Deploy this directory as a LiveKit Cloud agent using the LiveKit CLI. Configure the required environment variables in the LiveKit Cloud agent deployment before publishing it. The registered agent name is `karacter`; it must match the name dispatched by the Vercel server function.