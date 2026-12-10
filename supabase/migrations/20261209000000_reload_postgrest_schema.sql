-- Refresh PostgREST schema cache after all tables, functions, and policies are created.
NOTIFY pgrst, 'reload schema';
