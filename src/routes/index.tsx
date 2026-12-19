import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { Session } from "@supabase/supabase-js";
import {
  Activity,
  AudioLines,
  Cable,
  CircleStop,
  Clock3,
  LockKeyhole,
  Mic,
  MicOff,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wifi,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { askKaracter } from "@/lib/karacter.functions";
import { DEFAULT_LIVE_VOICE, isLiveVoiceId, LIVE_VOICE_OPTIONS, type LiveVoiceId } from "@/lib/live-voice-options";
import { cn } from "@/lib/utils";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";

type TextMessage = { role: "user" | "assistant"; content: string };
type DialogueLine = {
  id: string;
  speaker: "you" | "karacter";
  text: string;
  source: "voice" | "text";
};

const suggestions = [
  "Give me a concise briefing",
  "Which services could I connect later?",
  "Explain a complex idea clearly",
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KARACTER — Voice Command Console" },
      {
        name: "description",
        content: "A voice-first personal assistant with a focused command console and transparent service status.",
      },
      { property: "og:title", content: "KARACTER — Voice Command Console" },
      {
        property: "og:description",
        content: "A voice-first personal assistant with a focused command console and transparent service status.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "KARACTER — Voice Command Console" },
      {
        name: "twitter:description",
        content: "A voice-first personal assistant with a focused command console and transparent service status.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [authPending, setAuthPending] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    try {
      const auth = supabase.auth;
      const { data } = auth.onAuthStateChange((_event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        setAuthReady(true);
        setAuthError(null);
      });
      unsubscribe = () => data.subscription.unsubscribe();

      void auth.getSession().then(({ data: sessionData, error }) => {
        if (!active) return;
        if (error) {
          setAuthError("KARACTER could not verify your session. Please try again.");
          console.error("Supabase session check failed", error);
        } else {
          setSession(sessionData.session);
        }
        setAuthReady(true);
      }).catch((error: unknown) => {
        if (!active) return;
        setAuthError("KARACTER could not verify your session. Please try again.");
        setAuthReady(true);
        console.error("Supabase session check failed", error);
      });
    } catch (error) {
      setAuthError("Authentication is not configured. Add the Supabase environment variables.");
      setAuthReady(true);
      console.error("Supabase client initialization failed", error);
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const requestMagicLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || authPending) return;

    setAuthPending(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: window.location.origin,
          shouldCreateUser: true,
        },
      });
      if (error) throw error;
      setAuthNotice("If the address can receive sign-in links, one is on its way.");
    } catch (error) {
      console.error("Supabase magic-link request failed", error);
      setAuthError("The sign-in link could not be sent. Check your email settings and try again.");
    } finally {
      setAuthPending(false);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      console.error("Supabase sign-out failed", error);
      setAuthError("KARACTER could not sign you out. Please try again.");
    }
  };

  if (!authReady) {
    return (
      <main className="karacter-shell flex min-h-screen items-center justify-center px-6">
        <p className="voice-notice" role="status">Verifying secure session…</p>
      </main>
    );
  }

  if (!session) {
    return (
      <SignInScreen
        email={email}
        error={authError}
        notice={authNotice}
        onEmailChange={setEmail}
        onSubmit={(event) => void requestMagicLink(event)}
        pending={authPending}
      />
    );
  }

  return <Dashboard authError={authError} email={session.user.email} onSignOut={() => void signOut()} />;
}

function SignInScreen({
  email,
  error,
  notice,
  onEmailChange,
  onSubmit,
  pending,
}: {
  email: string;
  error: string | null;
  notice: string | null;
  onEmailChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  return (
    <main className="karacter-shell flex min-h-screen items-center justify-center px-6 py-12">
      <div className="karacter-grid-background" aria-hidden="true" />
      <section className="hud-panel relative z-10 w-full max-w-md p-6 sm:p-8" aria-labelledby="sign-in-title">
        <div className="karacter-wordmark mb-8">
          <div className="brand-glyph" aria-hidden="true">K</div>
          <div>
            <div className="brand-name">KARACTER</div>
            <div className="brand-edition">Personal intelligence</div>
          </div>
        </div>
        <div className="intro-kicker">Secure access // Supabase Auth</div>
        <h1 className="workspace-title mt-2 text-3xl" id="sign-in-title">Sign in</h1>
        <p className="workspace-subtitle mb-6">Receive a one-time sign-in link by email.</p>
        <form className="space-y-4" onSubmit={onSubmit}>
          <label className="micro-label block" htmlFor="auth-email">EMAIL ADDRESS</label>
          <Input
            autoComplete="email"
            className="border-hud-line bg-background/70"
            id="auth-email"
            onChange={(event) => onEmailChange(event.currentTarget.value)}
            required
            type="email"
            value={email}
          />
          <Button className="w-full" disabled={pending || !email.trim()} type="submit">
            {pending ? "Sending link…" : "Email me a sign-in link"}
          </Button>
        </form>
        {notice && <p className="mt-4 text-sm text-hud-green" role="status">{notice}</p>}
        {error && <p className="mt-4 text-sm text-destructive" role="alert">{error}</p>}
        <p className="mt-6 text-sm text-muted-foreground">
          Your conversations are temporary and are not saved to a database.
        </p>
      </section>
    </main>
  );
}

function Dashboard({ authError, email, onSignOut }: {
  authError: string | null;
  email: string | undefined;
  onSignOut: () => void;
}) {
  const askKaracterFn = useServerFn(askKaracter);
  const [selectedVoice, setSelectedVoice] = useState<LiveVoiceId>(DEFAULT_LIVE_VOICE);
  const [timeline, setTimeline] = useState<DialogueLine[]>([]);
  const [textHistory, setTextHistory] = useState<TextMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(false);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [localTime, setLocalTime] = useState<{ time: string; date: string; iso: string } | null>(null);
  const [sessionCreated, setSessionCreated] = useState(false);
  const [usageSeconds, setUsageSeconds] = useState<number | null>(null);
  const [sessionFinalized, setSessionFinalized] = useState<boolean | null>(null);
  const callNumber = useRef(0);
  const textSequence = useRef(0);
  const conversationRef = useRef<HTMLDivElement>(null);

  const onLiveEvent = useCallback((event: LiveEvent) => {
    if (event.type === "session.input_transcript.delta" || event.type === "session.output_transcript.delta") {
      const delta = event["delta"];
      if (typeof delta !== "string" || delta.length === 0) return;
      const speaker = event.type === "session.input_transcript.delta" ? "you" : "karacter";
      const rawStart = event["start_ms"];
      const startMs = typeof rawStart === "number" && Number.isFinite(rawStart) ? rawStart : 0;
      const id = `voice-${callNumber.current}-${speaker}-${startMs}`;
      setTimeline((current) => {
        const index = current.findIndex((line) => line.id === id);
        if (index < 0) return [...current, { id, speaker, text: delta, source: "voice" }];
        const existing = current[index];
        if (!existing) return current;
        const next = [...current];
        next[index] = { ...existing, text: existing.text + delta };
        return next;
      });
      setVoiceNotice(speaker === "you" ? "Listening to the latest exchange." : "KARACTER is responding.");
    }

    if (event.type === "gateway.session.created") {
      setSessionCreated(true);
      setUsageSeconds(0);
      setSessionFinalized(null);
    }
    if (typeof event.usage?.seconds === "number" && Number.isFinite(event.usage.seconds)) {
      setUsageSeconds(event.usage.seconds);
    }
    if (event.type === "app.closed") setSessionFinalized(event.finalized === true);
    if (event.type === "app.greeting.accepted") setVoiceNotice("Opening accepted. The voice channel is ready.");
    if (event.type === "app.greeting.error") setVoiceNotice(event.error?.message ?? "The opening could not be confirmed.");
    if (event.type === "app.delegation.pending") setVoiceNotice("Working through the detail; no external action is being taken.");
  }, []);

  const call = useLiveVoice({ onEvent: onLiveEvent });
  const selectedVoiceOption = LIVE_VOICE_OPTIONS.find((voice) => voice.id === selectedVoice);
  const billableSeconds = sessionCreated ? Math.max(15, usageSeconds ?? 0) : null;
  const callCanStart = call.status === "idle" || call.status === "closed";
  const callCanEnd = call.status !== "idle" && call.status !== "closed" && call.status !== "stopping";
  const channelLabel =
    call.status === "connected"
      ? "VOICE CHANNEL LIVE"
      : call.status === "connecting"
        ? "VOICE CHANNEL OPENING"
        : "VOICE CHANNEL STANDBY";

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setLocalTime({
        time: new Intl.DateTimeFormat(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(now),
        date: new Intl.DateTimeFormat(undefined, {
          weekday: "short",
          month: "short",
          day: "2-digit",
        }).format(now),
        iso: now.toISOString(),
      });
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const feed = conversationRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [timeline, thinking]);

  const startVoice = () => {
    callNumber.current += 1;
    setVoiceNotice("Requesting the microphone and opening a secure voice channel.");
    setSessionCreated(false);
    setUsageSeconds(null);
    setSessionFinalized(null);
    call.start(selectedVoice);
  };

  const submitText = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || thinking) return;

    const userMessage: TextMessage = { role: "user", content };
    const submittedMessages: TextMessage[] = [...textHistory, userMessage].slice(-12);
    setThinking(true);
    setTextError(null);
    try {
      const result = await askKaracterFn({ data: { messages: submittedMessages } });
      if (result.error) {
        setTextError(result.error);
        return;
      }

      const assistantMessage: TextMessage = { role: "assistant", content: result.answer };
      setTextHistory([...submittedMessages, assistantMessage].slice(-12));
      textSequence.current += 1;
      const sequence = textSequence.current;
      setTimeline((current) => [
        ...current,
        { id: `text-${sequence}-you`, speaker: "you", text: content, source: "text" },
        { id: `text-${sequence}-karacter`, speaker: "karacter", text: result.answer, source: "text" },
      ]);
      setDraft((current) => (current === content ? "" : current));
    } catch {
      setTextError("KARACTER couldn’t complete that reply. Your message is still here.");
    } finally {
      setThinking(false);
    }
  };

  const chooseSuggestion = (suggestion: string) => {
    setDraft(suggestion);
    setTextError(null);
  };

  return (
    <main className="karacter-shell">
      <div className="karacter-grid-background" aria-hidden="true" />
      <div className="karacter-frame relative z-10">
        <header className="karacter-topbar">
          <div className="karacter-wordmark" aria-label="KARACTER personal intelligence">
            <div className="brand-glyph" aria-hidden="true">K</div>
            <div>
              <div className="brand-name">KARACTER</div>
              <div className="brand-edition">Personal intelligence</div>
            </div>
          </div>
          <div className="topbar-readouts">
            <div className="channel-indicator" role="status">
              <span className={cn("status-light", call.status === "connected" && "status-light--live", call.status === "connecting" && "status-light--pending")} />
              {channelLabel}
            </div>
            <div className="flex items-center gap-2">
              <span className="max-w-32 truncate text-xs text-muted-foreground" title={email}>{email}</span>
              <Button onClick={onSignOut} size="sm" type="button" variant="outline">Sign out</Button>
            </div>
            <div>
              LOCAL TIME
              <time className="topbar-readout-value" dateTime={localTime?.iso}>
                {localTime?.time ?? "--:--:--"}
              </time>
            </div>
          </div>
        </header>
        {authError && <p className="mb-4 text-sm text-destructive" role="alert">{authError}</p>}

        <section className="workspace-intro" aria-labelledby="workspace-title">
          <div>
            <div className="intro-kicker">Voice command // 01</div>
            <h1 className="workspace-title" id="workspace-title">KARACTER</h1>
            <p className="workspace-subtitle">At your service.</p>
          </div>
          <div className="workspace-marker">Independent<br />command interface</div>
        </section>

        <div className="workspace-grid">
          <section className="hud-panel session-panel" aria-labelledby="voice-session-title">
            <div className="panel-heading">
              <div className="heading-copy">
                <Radio size={16} aria-hidden="true" />
                <h2 className="panel-title" id="voice-session-title">Voice session</h2>
              </div>
              <span className="panel-state">{call.status === "connected" ? "ACTIVE" : "STANDBY"}</span>
            </div>

            <div className={cn("orbit-stage", call.status === "connected" && "voice-active")}>
              <div className="karacter-orbit" aria-label={call.status === "connected" ? "Voice channel active" : "Voice channel standing by"} role="img">
                <div className="orbit-scan" aria-hidden="true" />
                <div className="orbit-crosshair" aria-hidden="true" />
                <div className="orbit-crosshair orbit-crosshair--vertical" aria-hidden="true" />
                <div className="orbit-core" aria-hidden="true">K</div>
              </div>
            </div>

            <div className={cn("signal-bars", call.status === "connected" && "voice-active")} aria-hidden="true">
              {Array.from({ length: 11 }, (_, index) => <span key={index} />)}
            </div>

            <div className="status-line" role="status">
              <span className={cn("status-light", call.status === "connected" && "status-light--live", call.status === "connecting" && "status-light--pending")} />
              {call.status === "connected"
                ? call.muted ? "Microphone muted" : "Listening for your voice"
                : call.status === "connecting"
                  ? "Opening voice channel"
                  : call.status === "stopping"
                    ? "Closing voice session"
                    : call.status === "closed"
                      ? "Session closed"
                      : "Standing by"}
            </div>
            <p className="voice-notice" aria-live="polite">
              {voiceNotice ?? "No external services are connected."}
            </p>

            <div className="voice-profile-row">
              <span className="voice-profile-label">VOICE PROFILE</span>
              <Select value={selectedVoice} onValueChange={(value) => {
                if (isLiveVoiceId(value)) setSelectedVoice(value);
              }}>
                <SelectTrigger className="voice-select" aria-label="Voice profile">
                  <SelectValue>{selectedVoiceOption?.label ?? "Vesper"}</SelectValue>
                </SelectTrigger>
                <SelectContent className="voice-select-content">
                  {LIVE_VOICE_OPTIONS.map((voice) => (
                    <SelectItem className="voice-select-item" key={voice.id} value={voice.id}>
                      <span>{voice.label}</span>
                      <span className="voice-option-description">{voice.description}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="call-actions">
              <Button className="start-button" disabled={!callCanStart} onClick={startVoice} type="button">
                <Mic aria-hidden="true" />
                {call.status === "connecting" ? "Starting" : "Start voice"}
              </Button>
              <Button disabled={!callCanEnd || !call.hasConnected} onClick={() => call.setMuted(!call.muted)} type="button" variant="outline">
                {call.muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
                {call.muted ? "Unmute" : "Mute"}
              </Button>
              <Button disabled={!callCanEnd} onClick={call.stop} type="button" variant="ghost">
                <CircleStop aria-hidden="true" />
                End call
              </Button>
            </div>
            {call.playbackBlocked && (
              <Button className="mt-2 w-full" onClick={call.resumePlayback} type="button" variant="secondary">
                <Volume2 aria-hidden="true" />
                Play KARACTER’s voice
              </Button>
            )}
            {call.error && <p className="voice-alert" role="alert">{call.error}</p>}
            <audio aria-label="KARACTER voice audio" className="native-audio" controls ref={call.audioRef} />
          </section>

          <section className="hud-panel conversation-panel" aria-labelledby="conversation-title">
            <div className="panel-heading">
              <div className="heading-copy">
                <AudioLines size={17} aria-hidden="true" />
                <h2 className="panel-title" id="conversation-title">Conversation log</h2>
              </div>
              <span className="panel-state">LIVE CAPTIONS</span>
            </div>

            <div className="conversation-feed" ref={conversationRef} role="log" aria-live="polite" aria-relevant="additions text">
              {timeline.length === 0 ? (
                <div className="empty-state">
                  <Activity size={21} aria-hidden="true" />
                  <p>Awaiting first exchange.</p>
                </div>
              ) : timeline.map((line) => (
                <article className={cn("dialogue-line", line.speaker === "karacter" && "dialogue-line--karacter", line.speaker === "you" && "dialogue-line--you")} key={line.id}>
                  <div className="message-heading">
                    <span className="message-speaker">{line.speaker === "you" ? "You" : "KARACTER"}</span>
                    <span className="message-source">{line.source === "voice" ? "Spoken" : "Text"}</span>
                  </div>
                  <p className="message-text">{line.text}</p>
                </article>
              ))}
              {thinking && <div className="voice-notice" role="status">KARACTER is considering your question…</div>}
            </div>

            {textError && <p className="text-alert" role="alert">{textError}</p>}

            <div className="composer-block">
              <div className="composer-heading">
                <label className="micro-label" htmlFor="text-message">Text channel // fallback</label>
                <span className="micro-label">{draft.length}/1600</span>
              </div>
              <form className="composer-form" onSubmit={(event) => void submitText(event)}>
                <Textarea
                  aria-label="Type a message to KARACTER"
                  className="message-input"
                  id="text-message"
                  maxLength={1600}
                  onChange={(event) => setDraft(event.currentTarget.value)}
                  placeholder="Type a question or task…"
                  rows={2}
                  value={draft}
                />
                <Button aria-label="Send message" disabled={thinking || !draft.trim()} size="icon" type="submit">
                  <Send aria-hidden="true" />
                </Button>
              </form>
            </div>
          </section>

          <aside className="telemetry-column" aria-label="System information">
            <section className="hud-panel telemetry-panel" aria-labelledby="telemetry-title">
              <div className="panel-heading">
                <div className="heading-copy">
                  <Activity size={16} aria-hidden="true" />
                  <h2 className="panel-title" id="telemetry-title">System telemetry</h2>
                </div>
                <span className="panel-state">LOCAL</span>
              </div>
              <div className="telemetry-list">
                <Readout label="Local clock" value={localTime?.time ?? "--:--:--"} detail={localTime?.date ?? "Waiting for local time"} accent="cyan" icon={Clock3} />
                <Readout label="Voice channel" value={call.status === "connected" ? "Connected" : call.status === "connecting" ? "Opening" : "Standby"} detail={call.status === "connected" ? "Microphone state shown above" : "Microphone not engaged"} accent={call.status === "connected" ? "green" : "amber"} icon={Wifi} />
                <Readout label="Billable voice" value={billableSeconds === null ? "—" : `${Math.ceil(billableSeconds)} sec`} detail={sessionCreated ? sessionFinalized === false ? "Final usage unconfirmed" : sessionFinalized === true ? "Final usage received" : "15-second minimum included" : "No active voice session"} accent="cyan" icon={Volume2} />
              </div>
              <div className="service-summary">
                <div className="service-summary-copy">
                  <h3 className="service-summary-title">Service links</h3>
                  <p className="service-summary-detail">0 connected · no device control</p>
                </div>
                <Button aria-label="View service connections" onClick={() => setConnectionsOpen(true)} size="icon" type="button" variant="outline">
                  <Cable aria-hidden="true" />
                </Button>
              </div>
              <div className="action-report">
                <ShieldCheck className="mt-0.5 shrink-0 text-hud-green" size={15} aria-hidden="true" />
                <p>No external actions have been taken.</p>
              </div>
            </section>

            <section className="hud-panel suggestion-panel" aria-labelledby="suggestions-title">
              <div className="suggestion-heading">
                <h2 className="panel-title" id="suggestions-title">
                  <Sparkles size={15} aria-hidden="true" />
                  Suggestions
                </h2>
                <Button
                  aria-pressed={suggestionsEnabled}
                  onClick={() => setSuggestionsEnabled((enabled) => !enabled)}
                  size="sm"
                  type="button"
                  variant={suggestionsEnabled ? "secondary" : "outline"}
                >
                  {suggestionsEnabled ? "On" : "Off"}
                </Button>
              </div>
              {suggestionsEnabled && (
                <div className="suggestion-grid">
                  {suggestions.map((suggestion) => (
                    <Button className="suggestion-button" key={suggestion} onClick={() => chooseSuggestion(suggestion)} type="button" variant="ghost">
                      {suggestion}
                    </Button>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>

        <Dialog open={connectionsOpen} onOpenChange={setConnectionsOpen}>
          <DialogContent className="connection-dialog">
            <DialogHeader>
              <DialogTitle>Service connections</DialogTitle>
              <DialogDescription className="connection-dialog-copy">
                No apps or devices are connected. KARACTER will not report controlling anything until you choose a service and connect it.
              </DialogDescription>
            </DialogHeader>
            <div className="connection-dialog-state">
              <LockKeyhole size={17} aria-hidden="true" />
              <span>Awaiting a service choice</span>
            </div>
            <p className="connection-dialog-copy">
              When you are ready, choose the app or device you want to connect first. Any future action will require your permission and a verified result.
            </p>
            <DialogFooter>
              <Button onClick={() => setConnectionsOpen(false)} type="button" variant="outline">Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}

function Readout({
  label,
  value,
  detail,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail: string;
  accent: "cyan" | "green" | "amber";
  icon: typeof Clock3;
}) {
  return (
    <div className="readout-line">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="shrink-0 text-hud-blue" size={15} aria-hidden="true" />
        <div className="min-w-0">
          <div className="readout-label">{label}</div>
          <span className="readout-detail">{detail}</span>
        </div>
      </div>
      <span className={cn("readout-value", `readout-accent--${accent}`)}>{value}</span>
    </div>
  );
}
