import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { deleteMyAccount } from "@/lib/account.functions";
import {
  DEFAULT_VOICE_PREFERENCE,
  isVoicePreferenceId,
  VOICE_PREFERENCES,
} from "@/lib/elevenlabs-voices";
import { displayNameSchema, newPasswordSchema } from "@/lib/profile";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseSession } from "@/hooks/use-supabase-session";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [{ title: "Profile — KARACTER" }],
  }),
  component: ProfilePage,
});

async function signOutAndClear() {
  const { error } = await supabase.auth.signOut();
  if (error) console.error("Supabase sign-out failed", error);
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
}

function ProfilePage() {
  const { session, authReady } = useSupabaseSession();
  const navigate = useNavigate();
  const deleteMyAccountFn = useServerFn(deleteMyAccount);

  const [fullName, setFullName] = useState("");
  const [voicePreference, setVoicePreference] = useState<string>(DEFAULT_VOICE_PREFERENCE);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const userId = session?.user.id;
  const email = session?.user.email;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase
      .from("profiles")
      .select("full_name, preferred_voice")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) {
          console.error("Could not load profile", loadError);
          return;
        }
        if (data?.full_name) setFullName(data.full_name);
        if (data?.preferred_voice && isVoicePreferenceId(data.preferred_voice)) {
          setVoicePreference(data.preferred_voice);
        }
      });
    return () => {
      active = false;
    };
  }, [userId]);

  if (!authReady) {
    return (
      <main className="karacter-shell flex min-h-screen items-center justify-center px-6">
        <p className="voice-notice" role="status">
          Verifying secure session…
        </p>
      </main>
    );
  }
  if (!session) return <Navigate to="/auth" replace />;

  const saveDisplayName = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = displayNameSchema.safeParse(fullName);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid display name.");
      return;
    }
    if (!userId) return;
    setSaving(true);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data })
      .eq("id", userId);
    setSaving(false);
    if (updateError) {
      console.error("Could not save display name", updateError);
      setError("Could not save your display name. Please try again.");
      return;
    }
    setFullName(parsed.data);
    setNotice("Display name saved.");
  };

  const changeVoicePreference = async (value: string) => {
    if (!isVoicePreferenceId(value) || !userId) return;
    setError(null);
    setNotice(null);
    setVoicePreference(value);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ preferred_voice: value })
      .eq("id", userId);
    if (updateError) {
      console.error("Could not save voice preference", updateError);
      setError("Could not save your voice preference. Please try again.");
      return;
    }
    setNotice("Voice preference saved.");
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = newPasswordSchema.safeParse(newPassword);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid password.");
      return;
    }
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data,
    });
    setSaving(false);
    if (updateError) {
      console.error("Could not update password", updateError);
      setError("Could not update your password. Please try again.");
      return;
    }
    setNewPassword("");
    setNotice("Password updated.");
  };

  const handleSignOut = async () => {
    await signOutAndClear();
    void navigate({ to: "/" });
  };

  const handleDeleteAccount = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteMyAccountFn();
      await signOutAndClear();
      void navigate({ to: "/" });
    } catch (deleteError) {
      console.error("Account deletion failed", deleteError);
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete your account. Please try again.",
      );
      setDeleting(false);
    }
  };

  return (
    <main className="karacter-shell min-h-screen px-6 py-12">
      <div className="karacter-grid-background" aria-hidden="true" />
      <div className="karacter-frame relative z-10 flex flex-col gap-6">
        <header className="karacter-topbar">
          <div className="karacter-wordmark" aria-label="KARACTER personal intelligence">
            <img className="brand-glyph" src="/logo.svg" alt="" aria-hidden="true" />
            <div>
              <div className="brand-name">KARACTER</div>
              <div className="brand-edition">Personal intelligence</div>
            </div>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/app">Back to console</Link>
          </Button>
        </header>

        <h1 className="workspace-title text-3xl">Profile &amp; settings</h1>
        <p className="workspace-subtitle">
          Manage your account details, voice preference, security, and data.
        </p>

        {notice && (
          <p className="voice-notice" aria-live="polite">
            {notice}
          </p>
        )}
        {error && (
          <p className="voice-alert" role="alert">
            {error}
          </p>
        )}

        <section className="hud-panel p-6" aria-labelledby="account-title">
          <h2 className="panel-title" id="account-title">
            Account
          </h2>
          <div className="mt-4 flex flex-col gap-4">
            <div>
              <Label htmlFor="profile-email">Email address</Label>
              <Input id="profile-email" value={email ?? ""} readOnly disabled />
            </div>
            <form onSubmit={(event) => void saveDisplayName(event)} className="flex flex-col gap-2">
              <Label htmlFor="profile-full-name">Display name</Label>
              <div className="flex gap-2">
                <Input
                  id="profile-full-name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Your display name"
                  maxLength={100}
                />
                <Button type="submit" disabled={saving} variant="outline">
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </form>
          </div>
        </section>

        <section className="hud-panel p-6" aria-labelledby="voice-title">
          <h2 className="panel-title" id="voice-title">
            Voice preference
          </h2>
          <p className="workspace-subtitle mt-1">
            Saved to your profile and used for your next voice session.
          </p>
          <div className="voice-profile-row mt-4">
            <span className="voice-profile-label">VOICE</span>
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
        </section>

        <section className="hud-panel p-6" aria-labelledby="security-title">
          <h2 className="panel-title" id="security-title">
            Security
          </h2>
          <form
            onSubmit={(event) => void changePassword(event)}
            className="mt-4 flex flex-col gap-2"
          >
            <Label htmlFor="profile-new-password">New password</Label>
            <div className="flex gap-2">
              <Input
                id="profile-new-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
              />
              <Button type="submit" disabled={saving} variant="outline">
                Update password
              </Button>
            </div>
          </form>
          <Button
            className="mt-4"
            onClick={() => void handleSignOut()}
            type="button"
            variant="outline"
          >
            Sign out
          </Button>
        </section>

        <section className="hud-panel p-6" aria-labelledby="danger-title">
          <h2 className="panel-title" id="danger-title">
            Danger zone
          </h2>
          <p className="workspace-subtitle mt-1">
            Deleting your account permanently removes your profile and data. This cannot be undone.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button className="mt-4" type="button" variant="destructive" disabled={deleting}>
                {deleting ? "Deleting…" : "Delete account"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your KARACTER account?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes your account and all associated data. This action cannot
                  be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void handleDeleteAccount()}>
                  Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </div>
    </main>
  );
}
