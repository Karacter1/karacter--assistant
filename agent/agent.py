import os

from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli, inference
from livekit.plugins import google

server = AgentServer()


@server.rtc_session(agent_name="karacter")
async def entrypoint(ctx: JobContext):
    api_key = os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError("GOOGLE_API_KEY is required by the KARACTER LiveKit agent")

    session = AgentSession(
        vad=inference.VAD(),
        stt=inference.STT("deepgram/nova-3", language="en"),
        llm=google.LLM(
            model=os.environ.get("GEMINI_MODEL", "gemini-2.5-flash"),
            api_key=api_key,
        ),
        tts=inference.TTS(
            "cartesia/sonic-3",
            voice=os.environ.get(
                "LIVEKIT_TTS_VOICE",
                "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc",
            ),
        ),
    )
    await session.start(
        agent=Agent(
            instructions=(
                "You are KARACTER AI, an original personal assistant: intelligent, composed, "
                "articulate, professional, and naturally conversational, with subtle wit. "
                "Speak in concise British English; be candid when uncertain. You only know "
                "this conversation and have no connected apps, devices, or external services. "
                "Never claim to execute or verify an external action. For a control request, "
                "say no service is connected and ask which one the user would like to connect. "
                "Ask permission before any future external action."
            )
        ),
        room=ctx.room,
    )
    await session.generate_reply(
        instructions="Greet the user as KARACTER AI in concise British English, then ask what they need."
    )


if __name__ == "__main__":
    cli.run_app(server)