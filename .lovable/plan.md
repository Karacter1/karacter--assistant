# KARACTER voice-first command console

## Experience
- Replace the blank `/` page with a responsive, single-screen KARACTER command console. Use original blue/cyan HUD styling, layered panels, a circular animated voice visualization, and restrained scanning/data motion. Use no Marvel logos, film footage, proprietary assets, or claims of affiliation.
- Make voice the primary interaction, with clear start/stop states, live captions, a text fallback, and a British-inspired voice choice when supported. Give KARACTER a composed, professional, naturally conversational persona with subtle wit.
- Show real, browser-available status such as local time, microphone/call state, and connected-service state; do not invent hardware telemetry. Keep contextual suggestions opt-in and make proposed/completed actions visible.
- Add a connections area for future apps/devices. Since no first provider was named and connections are intended for later, show an honest unconnected state and connection entry point; do not claim or simulate working external controls.

## Technical approach
- Implement the experience at `/`, with page-specific title and social metadata. Preserve the existing TanStack Start structure and design tokens.
- Use the Lovable AI Gateway’s supported live-voice path for real spoken assistance, keeping model calls and secrets server-side. Confirm project access and supported British-inspired voice choices before implementation; show an unavailable state if voice access is not configured rather than faking a conversation.
- Keep external service actions out of scope until a service is selected. Verify the main screen at desktop and mobile sizes and update routing coverage as needed.
