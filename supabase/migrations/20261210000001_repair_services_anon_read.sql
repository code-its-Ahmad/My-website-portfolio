-- Repair anonymous read access to public.services.
--
-- The preceding CMS migration (20261210000000_full_cms_control_and_settings.sql)
-- replaced the permissive SELECT policy with:
--
--   USING (is_active = true OR public.is_admin())
--
-- but EXECUTE on public.is_admin() is explicitly revoked from anon (see
-- 20260901103821 / 20260903073712). Postgres evaluates the policy as the anon
-- role and raises "permission denied for function is_admin", so PostgREST
-- answers the public services query with HTTP 401 instead of returning rows.
--
-- Splitting the policy in two keeps anonymous visitors away from is_admin()
-- entirely while admins still see inactive services. The table grant is
-- re-asserted in case it was lost during manual dashboard changes.

GRANT SELECT ON public.services TO anon, authenticated;

DROP POLICY IF EXISTS "Services are publicly readable" ON public.services;
DROP POLICY IF EXISTS "Active services are public" ON public.services;
DROP POLICY IF EXISTS "Admins can read all services" ON public.services;

CREATE POLICY "Active services are public"
  ON public.services
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

CREATE POLICY "Admins can read all services"
  ON public.services
  FOR SELECT
  TO authenticated
  USING (public.is_admin());
