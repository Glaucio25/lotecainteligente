DROP POLICY IF EXISTS "public read sync" ON public.sync_state;
REVOKE ALL ON public.sync_state FROM anon, authenticated;
GRANT ALL ON public.sync_state TO service_role;