import { createFileRoute, Link } from "@tanstack/react-router";
import { AudioLines, Cable, Mic, ShieldCheck, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KARACTER — Voice-first personal assistant" },
      {
        name: "description",
        content:
          "KARACTER is a voice-first personal assistant with live captions, a text channel, and transparent service status. Sign in to start a conversation.",
      },
      { property: "og:title", content: "KARACTER — Voice-first personal assistant" },
      {
        property: "og:description",
        content:
          "A voice-first personal assistant with live captions, a text channel, and transparent service status.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
});

const features = [
  {
    icon: Mic,
    title: "Voice sessions",
    description:
      "Speak naturally with KARACTER over a LiveKit voice channel. Live captions keep every word of the conversation visible.",
  },
  {
    icon: AudioLines,
    title: "Text channel",
    description:
      "Prefer typing? Ask questions in the text console and get concise, articulate replies in British English.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    description:
      "Authentication is handled by Supabase Auth with email and password. Conversations stay in your browser session.",
  },
  {
    icon: Cable,
    title: "Service links",
    description:
      "KARACTER reports an honest unconnected state today. No apps or devices are controlled without your explicit permission.",
  },
] as const;

function LandingPage() {
  return (
    <main className="karacter-shell">
      <div className="karacter-grid-background" aria-hidden="true" />
      <div className="karacter-frame relative z-10">
        <header className="karacter-topbar">
          <div className="karacter-wordmark" aria-label="KARACTER personal intelligence">
            <div className="brand-glyph" aria-hidden="true">
              K
            </div>
            <div>
              <div className="brand-name">KARACTER</div>
              <div className="brand-edition">Personal intelligence</div>
            </div>
          </div>
          <div className="topbar-readouts">
            <Button asChild size="sm" variant="outline">
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        </header>

        <section className="workspace-intro" aria-labelledby="landing-title">
          <div>
            <div className="intro-kicker">Voice-first // personal assistant</div>
            <h1 className="workspace-title" id="landing-title">
              KARACTER
            </h1>
            <p className="workspace-subtitle">At your service.</p>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
              KARACTER is a voice-first personal assistant. Hold a spoken conversation with live
              captions, or switch to the text channel whenever you prefer. Intelligent, composed,
              and transparent about what it can and cannot do.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="start-button">
                <Link to="/auth">
                  <Sparkles aria-hidden="true" />
                  Get started
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/app">Open the console</Link>
              </Button>
            </div>
          </div>
          <div className="workspace-marker">
            Independent
            <br />
            command interface
          </div>
        </section>

        <div className="workspace-grid">
          {features.map((feature) => (
            <section
              className="hud-panel p-5"
              key={feature.title}
              aria-labelledby={`feature-${feature.title.replace(/\s+/g, "-").toLowerCase()}`}
            >
              <div className="panel-heading">
                <div className="heading-copy">
                  <feature.icon size={16} aria-hidden="true" />
                  <h2
                    className="panel-title"
                    id={`feature-${feature.title.replace(/\s+/g, "-").toLowerCase()}`}
                  >
                    {feature.title}
                  </h2>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {feature.description}
              </p>
            </section>
          ))}
        </div>

        <section className="hud-panel mt-6 p-5" aria-labelledby="landing-cta-title">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="panel-title" id="landing-cta-title">
                Ready when you are
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Create an account with your email and a password, then start a voice or text
                session.
              </p>
            </div>
            <Button asChild>
              <Link to="/auth">Sign in or create an account</Link>
            </Button>
          </div>
        </section>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 pb-6 text-xs text-muted-foreground">
          <span>KARACTER — personal intelligence</span>
          <span>No external actions are taken without your permission.</span>
        </footer>
      </div>
    </main>
  );
}
