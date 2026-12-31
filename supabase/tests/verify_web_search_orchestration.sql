DO $verify$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['search_runs', 'search_results', 'search_context_items'] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class AS relation
      JOIN pg_catalog.pg_namespace AS schema
        ON schema.oid = relation.relnamespace
      WHERE schema.nspname = 'public'
        AND relation.relname = table_name
        AND relation.relkind = 'r'
        AND relation.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Missing table or row-level security is disabled: public.%', table_name;
    END IF;

    IF (
      SELECT count(*)
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public' AND tablename = table_name
    ) <> 1 THEN
      RAISE EXCEPTION 'Unexpected policy count on public.%', table_name;
    END IF;

    IF pg_catalog.has_table_privilege('authenticated', format('public.%I', table_name), 'INSERT')
      OR pg_catalog.has_table_privilege('authenticated', format('public.%I', table_name), 'UPDATE')
      OR pg_catalog.has_table_privilege('authenticated', format('public.%I', table_name), 'DELETE') THEN
      RAISE EXCEPTION 'Authenticated users have unexpected write privileges on public.%', table_name;
    END IF;

    IF pg_catalog.has_table_privilege('anon', format('public.%I', table_name), 'SELECT') THEN
      RAISE EXCEPTION 'Anonymous users can read public.%', table_name;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public' AND tablename = 'search_runs'
      AND indexname = 'search_runs_conversation_owner_idx'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public' AND tablename = 'search_results'
      AND indexname = 'search_results_run_position_idx'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public' AND tablename = 'search_context_items'
      AND indexname = 'search_context_items_unrevealed_idx'
  ) THEN
    RAISE EXCEPTION 'Missing web-search orchestration indexes';
  END IF;
END;
$verify$;
