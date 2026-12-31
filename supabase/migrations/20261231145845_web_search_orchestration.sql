CREATE TABLE public.search_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  query TEXT NOT NULL CHECK (char_length(btrim(query)) BETWEEN 1 AND 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'succeeded', 'failed')),
  provider TEXT NOT NULL DEFAULT 'google',
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT search_runs_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.conversations(id, user_id) ON DELETE CASCADE,
  CONSTRAINT search_runs_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE TABLE public.search_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.search_runs(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  url TEXT NOT NULL CHECK (char_length(url) BETWEEN 1 AND 2000 AND url ~ '^https?://'),
  domain TEXT NOT NULL CHECK (char_length(btrim(domain)) BETWEEN 1 AND 180),
  snippet TEXT,
  retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revealed_at TIMESTAMPTZ,
  CONSTRAINT search_results_run_position_key UNIQUE (run_id, position),
  CONSTRAINT search_results_run_url_key UNIQUE (run_id, url)
);

CREATE TABLE public.search_context_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  result_id UUID NOT NULL REFERENCES public.search_results(id) ON DELETE CASCADE,
  relevance INTEGER NOT NULL CHECK (relevance BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revealed_at TIMESTAMPTZ,
  CONSTRAINT search_context_items_result_key UNIQUE (result_id),
  CONSTRAINT search_context_items_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.conversations(id, user_id) ON DELETE CASCADE,
  CONSTRAINT search_context_items_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE
);

REVOKE ALL ON TABLE public.search_runs FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.search_results FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.search_context_items FROM PUBLIC, anon;

GRANT SELECT ON TABLE public.search_runs TO authenticated;
GRANT SELECT ON TABLE public.search_results TO authenticated;
GRANT SELECT ON TABLE public.search_context_items TO authenticated;
GRANT ALL ON TABLE public.search_runs TO service_role;
GRANT ALL ON TABLE public.search_results TO service_role;
GRANT ALL ON TABLE public.search_context_items TO service_role;

ALTER TABLE public.search_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_context_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own search runs"
  ON public.search_runs
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can read their own search results"
  ON public.search_results
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.search_runs AS run
      WHERE run.id = search_results.run_id
        AND run.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Users can read their own search context"
  ON public.search_context_items
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE INDEX search_runs_conversation_owner_idx
  ON public.search_runs (conversation_id, user_id);
CREATE INDEX search_runs_user_created_idx
  ON public.search_runs (user_id, created_at DESC);
CREATE INDEX search_results_run_position_idx
  ON public.search_results (run_id, position);
CREATE INDEX search_context_items_conversation_owner_idx
  ON public.search_context_items (conversation_id, user_id);
CREATE INDEX search_context_items_user_created_idx
  ON public.search_context_items (user_id, created_at DESC);
CREATE INDEX search_context_items_unrevealed_idx
  ON public.search_context_items (conversation_id, user_id, created_at)
  WHERE revealed_at IS NULL;
