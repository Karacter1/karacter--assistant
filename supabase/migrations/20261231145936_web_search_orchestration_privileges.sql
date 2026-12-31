REVOKE ALL ON TABLE public.search_runs FROM authenticated;
REVOKE ALL ON TABLE public.search_results FROM authenticated;
REVOKE ALL ON TABLE public.search_context_items FROM authenticated;

GRANT SELECT ON TABLE public.search_runs TO authenticated;
GRANT SELECT ON TABLE public.search_results TO authenticated;
GRANT SELECT ON TABLE public.search_context_items TO authenticated;
