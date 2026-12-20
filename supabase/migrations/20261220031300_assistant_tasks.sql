-- Per-user assistant task tracking only. This migration adds no background
-- execution, scheduling, reminders, or generated reports.

CREATE TABLE public.assistant_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  details TEXT NOT NULL DEFAULT ''
    CHECK (char_length(details) <= 5000),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'in_progress', 'blocked', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.assistant_tasks FROM PUBLIC, anon;
GRANT SELECT, DELETE ON TABLE public.assistant_tasks TO authenticated;
GRANT INSERT (title, details) ON TABLE public.assistant_tasks TO authenticated;
GRANT UPDATE (title, details, status) ON TABLE public.assistant_tasks TO authenticated;
GRANT ALL ON TABLE public.assistant_tasks TO service_role;
ALTER TABLE public.assistant_tasks ENABLE ROW LEVEL SECURITY;

CREATE INDEX assistant_tasks_user_updated_idx
  ON public.assistant_tasks (user_id, updated_at DESC);

CREATE POLICY "Users can read their own assistant tasks"
  ON public.assistant_tasks
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can create their own assistant tasks"
  ON public.assistant_tasks
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can update their own assistant tasks"
  ON public.assistant_tasks
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can delete their own assistant tasks"
  ON public.assistant_tasks
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TRIGGER assistant_tasks_set_updated_at
  BEFORE UPDATE ON public.assistant_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
