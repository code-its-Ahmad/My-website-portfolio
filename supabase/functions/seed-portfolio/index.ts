import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import { corsHeaders, json } from '../_shared/cors.ts';
import { requireAdmin } from '../_shared/admin.ts';
import data from './data.json' with { type: 'json' };

/**
 * Idempotent starter content importer triggered explicitly by the owner from Admin Dashboard.
 * Never overwrites existing rows — each table is only populated when currently empty.
 */

const TABLES = [
  'projects',
  'skills',
  'experiences',
  'services',
  'certificates',
  'testimonials',
  'chatbot_knowledge',
  'promo_codes',
  'contact_messages',
  'analytics_events',
] as const;

const SEQUENCED = TABLES;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );

  // Open only before an admin owner exists; once claimed, require authenticated owner.
  const { count: ownerCount } = await supabase
    .from('user_roles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'admin');

  if ((ownerCount ?? 0) > 0) {
    const ctx = await requireAdmin(req);
    if (ctx instanceof Response) return ctx;
  }

  const seeded: Record<string, number | string> = {};

  try {
    const payloadData = data as Record<string, unknown[]>;

    // Singletons (id = 1): profile & site_settings
    for (const singleton of ['profile', 'site_settings'] as const) {
      const rows = payloadData[singleton] ?? [];
      if (!rows.length) {
        seeded[singleton] = 0;
        continue;
      }

      const { count, error: countErr } = await supabase
        .from(singleton)
        .select('id', { count: 'exact', head: true });
      if (countErr) throw new Error(`${singleton} count: ${countErr.message}`);

      if ((count ?? 0) > 0) {
        seeded[singleton] = 'skipped (already has content)';
      } else {
        const { error } = await supabase.from(singleton).insert(rows[0] as object);
        if (error) throw new Error(`${singleton}: ${error.message}`);
        seeded[singleton] = 1;
      }
    }

    for (const table of TABLES) {
      const rows = (payloadData[table] ?? []) as object[];
      if (!rows.length) {
        seeded[table] = 0;
        continue;
      }

      const { count, error: countError } = await supabase
        .from(table)
        .select('id', { count: 'exact', head: true });
      if (countError) throw new Error(`${table} count: ${countError.message}`);

      if ((count ?? 0) > 0) {
        seeded[table] = 'skipped (already has content)';
        continue;
      }

      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from(table).insert(rows.slice(i, i + 200));
        if (error) throw new Error(`${table}: ${error.message}`);
      }
      seeded[table] = rows.length;
    }

    for (const table of SEQUENCED) {
      try {
        await supabase.rpc('resync_identity', { _table: table });
      } catch {
        // Non-fatal if a table had no rows.
      }
    }

    return json({ message: 'Starter portfolio content imported.', seeded });
  } catch (err) {
    console.error('seed-portfolio failed:', err);
    return json({ error: err instanceof Error ? err.message : 'Unexpected error.', seeded }, 500);
  }
});
