import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

const SESSION_TIMEOUT_MS = 15_000;

export type SupabaseSessionState = {
  session: Session | null;
  authReady: boolean;
  authError: string | null;
};

export function useSupabaseSession(): SupabaseSessionState {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const timeoutId = window.setTimeout(() => {
      if (!active) return;
      setAuthError("KARACTER could not verify your session. Check your connection and reload.");
      setAuthReady(true);
    }, SESSION_TIMEOUT_MS);

    const finish = (nextSession: Session | null, error: string | null) => {
      if (!active) return;
      window.clearTimeout(timeoutId);
      setSession(nextSession);
      setAuthError(error);
      setAuthReady(true);
    };

    try {
      const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        finish(nextSession, null);
      });
      unsubscribe = () => data.subscription.unsubscribe();

      void supabase.auth
        .getSession()
        .then(({ data: sessionData, error }) => {
          if (error) {
            console.error("Supabase session check failed", error);
            finish(null, "KARACTER could not verify your session. Please try again.");
            return;
          }
          finish(sessionData.session, null);
        })
        .catch((error: unknown) => {
          console.error("Supabase session check failed", error);
          finish(null, "KARACTER could not verify your session. Please try again.");
        });
    } catch (error) {
      console.error("Supabase client initialization failed", error);
      finish(null, "Authentication is not configured. Add the Supabase environment variables.");
    }

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      unsubscribe?.();
    };
  }, []);

  return { session, authReady, authError };
}
