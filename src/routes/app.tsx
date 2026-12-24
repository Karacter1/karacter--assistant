import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { askKaracter } from "@/lib/karacter.functions";
import { createElevenLabsSession } from "@/lib/elevenlabs.functions";
import {
  DEFAULT_VOICE_PREFERENCE,
  isVoicePreferenceId,
  VOICE_PREFERENCES,
} from "@/lib/elevenlabs-voices";
import { cn } from "@/lib/utils";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { useSupabaseSession } from "@/hooks/use-supabase-session";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "Console — KARACTER" },
      {
        name: "description",
        content: "The KARACTER voice and text command console.",
      },
    ],
  }),
  component: AppGate,
});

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

function AppGate() {
  const { session, authReady, authError } = useSupabaseSession();

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Supabase sign-out failed", error);
    }
    // Clear residual Supabase auth tokens and cached data so no session
    // data survives sign-out in this browser.
    try {
      const tokenKeys = Object.keys(window.localStorage).filter(
        (key) => key.startsWith("sb-") && key.endsWith("-auth-token"),
      );
      tokenKeys.forEach((key) => window.localStorage.removeItem(key));
      window.sessionStorage.clear();
      if ("caches" in window) {
        const names = await window.caches.keys();
        await Promise.all(names.map((name) => window.caches.delete(name)));
      }
    } catch (storageError) {
      console.error("Could not clear local auth storage", storageError);
    }
  };

  if (!authReady) {
    return (
      <main className="karacter-shell flex min-h-screen items-center justify-center px-6">
        <p className="voice-notice" role="status">
          Verifying secure session…
        </p>
      </main>
    );
  }

  if (!session) {
    if (authError) {
      return (
        <main className="karacter-shell flex min-h-screen items-center justify-center px-6">
          <div className="hud-panel w-full max-w-md p-6 text-center">
            <p className="text-sm text-destructive" role="alert">
              {authError}
            </p>
            <Link className="mt-4 inline-block text-sm underline underline-offset-4" to="/auth">
              Go to sign in
            </Link>
          </div>
        </main>
      );
    }
    return <Navigate to="/auth" replace />;
  }

  return (
    <Dashboard
      userId={session.user.id}
      email={session.user.email}
      onSignOut={() => void signOut()}
    />
  );
}

function Dashboard({
  userId,
  email,
  onSignOut,
}: {
  userId: string;
  email: string | undefined;
  onSignOut: () => void;
}) {
  const askKaracterFn = useServerFn(askKaracter);
  const createElevenLabsSessionFn = useServerFn(createElevenLabsSession);
  const [timeline, setTimeline] = useState<DialogueLine[]>([]);
  const [textHistory, setTextHistory] = useState<TextMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voicePreference, setVoicePreference] = useState<string>(DEFAULT_VOICE_PREFERENCE);
  const [voiceSaveError, setVoiceSaveError] = useState<string | null>(null);
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(false);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [localTime, setLocalTime] = useState<{ time: string; date: string; iso: string } | null>(
    null,
  );
  const callNumber = useRef(0);
  const textSequence = useRef(0);
  const conversationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void supabase
      .from("profiles")
      .select("preferred_voice")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Could not load voice preference", error);
          return;
        }
        if (data?.preferred_voice && isVoicePreferenceId(data.preferred_voice)) {
          setVoicePreference(data.preferred_voice);
        }
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const onLiveEvent = useCallback((event: LiveEvent) => {
    if (
      event.type === "session.input_transcript.delta" ||
      event.type === "session.output_transcript.delta"
    ) {
      const delta = event["delta"];
      if (typeof delta !== "string" || delta.length === 0) return;
      const speaker = event.type === "session.input_transcript.delta" ? "you" : "karacter";
      const id = `voice-${callNumber.current}-${speaker}-${event.segment_id ?? "message"}`;
      setTimeline((current) => {
        const index = current.findIndex((line) => line.id === id);
        if (index < 0) return [...current, { id, speaker, text: delta, source: "voice" }];
        const existing = current[index];
        if (!existing) return current;
        const next = [...current];
        next[index] = { ...existing, text: existing.text + delta };
        return next;
      });
      setVoiceNotice(
        speaker === "you" ? "Listening to the latest exchange." : "KARACTER is responding.",
      );
    }

    if (event.type === "app.connected") setVoiceNotice("ElevenLabs voice session connected.");
    if (event.type === "app.closed") setVoiceNotice("Voice session ended.");
  }, []);

  const call = useLiveVoice({
    getSession: (preference) =>
      createElevenLabsSessionFn({ data: { voicePreference: preference } }),
    voicePreference,
    onEvent: onLiveEvent,
  });

  const changeVoicePreference = async (value: string) => {
    if (!isVoicePreferenceId(value)) return;
    setVoicePreference(value);
    setVoiceSaveError(null);
    const { error } = await supabase
      .from("profiles")
      .update({ preferred_voice: value })
      .eq("id", userId);
    if (error) {
      console.error("Could not save voice preference", error);
      setVoiceSaveError("Could not save your voice preference. Please try again.");
      return;
    }
    if (call.status === "connected" || call.status === "connecting") {
      setVoiceNotice("Voice preference saved — it applies to your next call.");
    }
  };
  const callCanStart = call.status === "idle" || call.status === "closed";
  const callCanEnd =
    call.status !== "idle" && call.status !== "closed" && call.status !== "stopping";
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
    setVoiceNotice("Requesting the microphone and starting an ElevenLabs voice session.");
    call.start();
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
        {
          id: `text-${sequence}-karacter`,
          speaker: "karacter",
          text: result.answer,
          source: "text",
        },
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
            <img className="brand-glyph" src="/logo.svg" alt="" aria-hidden="true" />
            <div>
              <div className="brand-name">KARACTER</div>
              <div className="brand-edition">Personal intelligence</div>
            </div>
          </div>
          <div className="topbar-readouts">
            <div className="channel-indicator" role="status">
              <span
                className={cn(
                  "status-light",
                  call.status === "connected" && "status-light--live",
                  call.status === "connecting" && "status-light--pending",
                )}
              />
              {channelLabel}
            </div>
            <div className="flex items-center gap-2">
              <span className="max-w-32 truncate text-xs text-muted-foreground" title={email}>
                {email}
              </span>
              <Button onClick={onSignOut} size="sm" type="button" variant="outline">
                Sign out
              </Button>
            </div>
            <div>
              LOCAL TIME
              <time className="topbar-readout-value" dateTime={localTime?.iso}>
                {localTime?.time ?? "--:--:--"}
              </time>
            </div>
          </div>
        </header>

        <section className="workspace-intro" aria-labelledby="workspace-title">
          <div>
            <div className="intro-kicker">Voice command // 01</div>
            <h1 className="workspace-title" id="workspace-title">
              KARACTER
            </h1>
            <p className="workspace-subtitle">At your service.</p>
          </div>
          <div className="workspace-marker">
            Independent
            <br />
            command interface
          </div>
        </section>

        <div className="workspace-grid">
          <section className="hud-panel session-panel" aria-labelledby="voice-session-title">
            <div className="panel-heading">
              <div className="heading-copy">
                <Radio size={16} aria-hidden="true" />
                <h2 className="panel-title" id="voice-session-title">
                  Voice session
                </h2>
              </div>
              <span className="panel-state">
                {call.status === "connected" ? "ACTIVE" : "STANDBY"}
              </span>
            </div>

            <div className={cn("orbit-stage", call.status === "connected" && "voice-active")}>
              <div
                className="karacter-orbit"
                aria-label={
                  call.status === "connected" ? "Voice channel active" : "Voice channel standing by"
                }
                role="img"
              >
                <div className="orbit-scan" aria-hidden="true" />
                <div className="orbit-crosshair" aria-hidden="true" />
                <div className="orbit-crosshair orbit-crosshair--vertical" aria-hidden="true" />
                <div className="orbit-core" aria-hidden="true">
                  K
                </div>
              </div>
            </div>

            <div
              className={cn("signal-bars", call.status === "connected" && "voice-active")}
              aria-hidden="true"
            >
              {Array.from({ length: 11 }, (_, index) => (
                <span key={index} />
              ))}
            </div>

            <div className="status-line" role="status">
              <span
                className={cn(
                  "status-light",
                  call.status === "connected" && "status-light--live",
                  call.status === "connecting" && "status-light--pending",
                )}
              />
              {call.status === "connected"
                ? call.muted
                  ? "Microphone muted"
                  : "Listening for your voice"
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
              <span className="voice-profile-label">VOICE PREFERENCE</span>
              <Select
                value={voicePreference}
                onValueChange={(value) => void changeVoicePreference(value)}
              >
                <SelectTrigger className="voice-select" aria-label="Voice preference">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="voice-select-content">
                  {VOICE_PREFERENCES.map((voice) => (
                    <SelectItem
                      className="voice-select-item"
                      key={voice.id}
                      value={voice.id}
                      data-description={voice.description}
                    >
                      {voice.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {voiceSaveError && (
              <p className="voice-alert" role="alert">
                {voiceSaveError}
              </p>
            )}

            <div className="call-actions">
              <Button
                className="start-button"
                disabled={!callCanStart}
                onClick={startVoice}
                type="button"
              >
                <Mic aria-hidden="true" />
                {call.status === "connecting" ? "Starting" : "Start voice"}
              </Button>
              <Button
                disabled={!callCanEnd || !call.hasConnected}
                onClick={() => call.setMuted(!call.muted)}
                type="button"
                variant="outline"
              >
                {call.muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
                {call.muted ? "Unmute" : "Mute"}
              </Button>
              <Button disabled={!callCanEnd} onClick={call.stop} type="button" variant="ghost">
                <CircleStop aria-hidden="true" />
                End call
              </Button>
            </div>
            {call.error && (
              <p className="voice-alert" role="alert">
                {call.error}
              </p>
            )}
          </section>

          <section className="hud-panel conversation-panel" aria-labelledby="conversation-title">
            <div className="panel-heading">
              <div className="heading-copy">
                <AudioLines size={17} aria-hidden="true" />
                <h2 className="panel-title" id="conversation-title">
                  Conversation log
                </h2>
              </div>
              <span className="panel-state">LIVE CAPTIONS</span>
            </div>

            <div
              className="conversation-feed"
              ref={conversationRef}
              role="log"
              aria-live="polite"
              aria-relevant="additions text"
            >
              {timeline.length === 0 ? (
                <div className="empty-state">
                  <Activity size={21} aria-hidden="true" />
                  <p>Awaiting first exchange.</p>
                </div>
              ) : (
                timeline.map((line) => (
                  <article
                    className={cn(
                      "dialogue-line",
                      line.speaker === "karacter" && "dialogue-line--karacter",
                      line.speaker === "you" && "dialogue-line--you",
                    )}
                    key={line.id}
                  >
                    <div className="message-heading">
                      <span className="message-speaker">
                        {line.speaker === "you" ? "You" : "KARACTER"}
                      </span>
                      <span className="message-source">
                        {line.source === "voice" ? "Spoken" : "Text"}
                      </span>
                    </div>
                    <p className="message-text">{line.text}</p>
                  </article>
                ))
              )}
              {thinking && (
                <div className="voice-notice" role="status">
                  KARACTER is considering your question…
                </div>
              )}
            </div>

            {textError && (
              <p className="text-alert" role="alert">
                {textError}
              </p>
            )}

            <div className="composer-block">
              <div className="composer-heading">
                <label className="micro-label" htmlFor="text-message">
                  Text channel // fallback
                </label>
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
                <Button
                  aria-label="Send message"
                  disabled={thinking || !draft.trim()}
                  size="icon"
                  type="submit"
                >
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
                  <h2 className="panel-title" id="telemetry-title">
                    System telemetry
                  </h2>
                </div>
                <span className="panel-state">LOCAL</span>
              </div>
              <div className="telemetry-list">
                <Readout
                  label="Local clock"
                  value={localTime?.time ?? "--:--:--"}
                  detail={localTime?.date ?? "Waiting for local time"}
                  accent="cyan"
                  icon={Clock3}
                />
                <Readout
                  label="Voice channel"
                  value={
                    call.status === "connected"
                      ? "Connected"
                      : call.status === "connecting"
                        ? "Opening"
                        : "Standby"
                  }
                  detail={
                    call.status === "connected"
                      ? "Microphone state shown above"
                      : "Microphone not engaged"
                  }
                  accent={call.status === "connected" ? "green" : "amber"}
                  icon={Wifi}
                />
                <Readout
                  label="Voice runtime"
                  value={call.status === "connected" ? "ElevenLabs" : "Offline"}
                  detail={
                    call.status === "connected"
                      ? "ElevenLabs voice session is active"
                      : "No active session"
                  }
                  accent={call.status === "connected" ? "green" : "amber"}
                  icon={Volume2}
                />
              </div>
              <div className="service-summary">
                <div className="service-summary-copy">
                  <h3 className="service-summary-title">Service links</h3>
                  <p className="service-summary-detail">0 connected · no device control</p>
                </div>
                <Button
                  aria-label="View service connections"
                  onClick={() => setConnectionsOpen(true)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <Cable aria-hidden="true" />
                </Button>
              </div>
              <div className="action-report">
                <ShieldCheck
                  className="mt-0.5 shrink-0 text-hud-green"
                  size={15}
                  aria-hidden="true"
                />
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
                    <Button
                      className="suggestion-button"
                      key={suggestion}
                      onClick={() => chooseSuggestion(suggestion)}
                      type="button"
                      variant="ghost"
                    >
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
                No apps or devices are connected. KARACTER will not report controlling anything
                until you choose a service and connect it.
              </DialogDescription>
            </DialogHeader>
            <div className="connection-dialog-state">
              <LockKeyhole size={17} aria-hidden="true" />
              <span>Awaiting a service choice</span>
            </div>
            <p className="connection-dialog-copy">
              When you are ready, choose the app or device you want to connect first. Any future
              action will require your permission and a verified result.
            </p>
            <DialogFooter>
              <Button onClick={() => setConnectionsOpen(false)} type="button" variant="outline">
                Close
              </Button>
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
