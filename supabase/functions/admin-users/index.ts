import { corsHeaders, EMAIL_RE, json, clean } from '../_shared/cors.ts';
import { requireAdmin } from '../_shared/admin.ts';

interface AuthUserSummary {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  roles: string[];
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  is_you: boolean;
}

const listDirectoryUsers = async (
  ctx: Exclude<Awaited<ReturnType<typeof requireAdmin>>, Response>,
): Promise<AuthUserSummary[]> => {
  const { data, error } = await ctx.service.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) throw new Error(error.message);

  const { data: roles, error: rolesError } = await ctx.service
    .from('user_roles')
    .select('user_id, role');
  if (rolesError) throw new Error(rolesError.message);

  const roleByUser = new Map<string, string[]>();
  for (const row of roles ?? []) {
    const list = roleByUser.get(row.user_id) ?? [];
    list.push(row.role);
    roleByUser.set(row.user_id, list);
  }

  return data.users.map((user) => ({
    id: user.id,
    email: user.email ?? '',
    name: (user.user_metadata?.name as string) ?? '',
    avatar_url: (user.user_metadata?.avatar_url as string) ?? '',
    roles: roleByUser.get(user.id) ?? [],
    created_at: user.created_at,
    last_sign_in_at: user.last_sign_in_at ?? null,
    email_confirmed: Boolean(user.email_confirmed_at),
    is_you: user.id === ctx.userId,
  }));
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const ctx = await requireAdmin(req);
  if (ctx instanceof Response) return ctx;

  try {
    const payload =
      req.method === 'GET' ? {} : await req.json().catch(() => ({} as Record<string, unknown>));
    const action = typeof payload.action === 'string' ? payload.action : 'list';

    if (action === 'list') {
      const users = await listDirectoryUsers(ctx);
      return json({ users });
    }

    if (action === 'create') {
      const email = clean(payload.email, 255).toLowerCase();
      const password = typeof payload.password === 'string' ? payload.password : '';
      const name = clean(payload.name, 120);
      const makeAdmin = Boolean(payload.is_admin);

      if (!email || !EMAIL_RE.test(email)) {
        return json({ error: 'Please provide a valid email address.' }, 400);
      }
      if (password.length < 8 || password.length > 128) {
        return json({ error: 'Password must be between 8 and 128 characters.' }, 400);
      }

      const { data: created, error: createErr } = await ctx.service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: name ? { name } : {},
      });
      if (createErr || !created.user) {
        return json({ error: createErr?.message || 'Could not create user.' }, 400);
      }

      if (makeAdmin) {
        const { error: roleErr } = await ctx.service
          .from('user_roles')
          .insert({ user_id: created.user.id, role: 'admin' });
        if (roleErr) {
          return json({ error: `User created, but assigning admin role failed: ${roleErr.message}` }, 500);
        }
      }

      const users = await listDirectoryUsers(ctx);
      return json({ user: users.find((u) => u.id === created.user.id) ?? null, users });
    }

    if (action === 'set_admin_role') {
      const targetUserId = clean(payload.user_id, 100);
      const makeAdmin = Boolean(payload.make_admin);
      if (!targetUserId) {
        return json({ error: 'Target user ID is required.' }, 400);
      }

      if (!makeAdmin) {
        if (targetUserId === ctx.userId) {
          return json({ error: 'You cannot revoke your own owner admin role while logged in.' }, 400);
        }
        const { count } = await ctx.service
          .from('user_roles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'admin');
        if ((count ?? 0) <= 1) {
          return json({ error: 'At least one admin account must remain active.' }, 400);
        }
        const { error: delErr } = await ctx.service
          .from('user_roles')
          .delete()
          .eq('user_id', targetUserId)
          .eq('role', 'admin');
        if (delErr) throw new Error(delErr.message);
      } else {
        const { data: existing } = await ctx.service
          .from('user_roles')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('role', 'admin')
          .maybeSingle();
        if (!existing) {
          const { error: insErr } = await ctx.service
            .from('user_roles')
            .insert({ user_id: targetUserId, role: 'admin' });
          if (insErr) throw new Error(insErr.message);
        }
      }

      const users = await listDirectoryUsers(ctx);
      return json({ success: true, users });
    }

    if (action === 'delete') {
      const targetUserId = clean(payload.user_id, 100);
      if (!targetUserId) {
        return json({ error: 'Target user ID is required.' }, 400);
      }
      if (targetUserId === ctx.userId) {
        return json({ error: 'You cannot delete your own active admin account.' }, 400);
      }

      const { data: targetAdmin } = await ctx.service
        .from('user_roles')
        .select('id')
        .eq('user_id', targetUserId)
        .eq('role', 'admin')
        .maybeSingle();

      if (targetAdmin) {
        const { count } = await ctx.service
          .from('user_roles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'admin');
        if ((count ?? 0) <= 1) {
          return json({ error: 'Cannot delete the sole remaining admin account.' }, 400);
        }
      }

      await ctx.service.from('user_roles').delete().eq('user_id', targetUserId);
      const { error: deleteErr } = await ctx.service.auth.admin.deleteUser(targetUserId);
      if (deleteErr) throw new Error(deleteErr.message);

      const users = await listDirectoryUsers(ctx);
      return json({ success: true, users });
    }

    return json({ error: `Unsupported action: ${action}` }, 400);
  } catch (err) {
    console.error('admin-users failed:', err);
    return json({ error: err instanceof Error ? err.message : 'User management operation failed.' }, 500);
  }
});
