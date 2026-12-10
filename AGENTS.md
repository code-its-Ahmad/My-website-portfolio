# AGENTS.md

Guidance for coding agents working in this repository.

## Project

Muhammad Ahmad's portfolio website + admin CMS. Frontend: React 19, TypeScript, Vite 7, Tailwind CSS 3. Backend: Supabase (Auth, PostgreSQL with RLS, Edge Functions, Storage).

## Commands

Run from the repository root:

- `npm install` — install dependencies (Node >= 22.5)
- `npm run dev` — dev server on port 8080
- `npm run build` — production build into `dist/`
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript project build (`tsc -b --noEmit`)
- `npm run preview` — preview the production build

Edge functions (Deno is installed as a project devDependency):

- `npx deno check --no-lock supabase/functions/*/index.ts` (list files explicitly; Deno does not expand the glob on Windows) — type-checks the edge functions.
- `npx deno lint --rules-exclude=no-import-prefix supabase/functions` — lints them. The exclusion is required because Supabase functions use `https://esm.sh/...` URL imports by convention; the rule only complains about that import style.

Local database validation (requires Docker Desktop running):

- `npx supabase db start` — starts a local Postgres container.
- `npx supabase db reset` — replays every migration on the local database. **Local only**; never pass a remote URL or linked project.
- `npx supabase db lint` — checks the local schema for typing errors.
- `npx supabase functions serve` — runs the edge functions locally.

Always run `lint`, `typecheck` and `build` before claiming a change is complete.

## Layout

- `src/api/services.ts` — the single data layer; all Supabase queries and edge-function calls go through it.
- `src/components/` — public sections, `admin/` managers, `common/` widgets, `3D/` scenes.
- `src/context/` — Theme, Auth, Portfolio, Sound, DeviceCapabilities providers.
- `src/integrations/supabase/` — generated client, DB types and auth storage. Do not hand-edit generated files unless necessary.
- `supabase/functions/` — Deno edge functions; shared helpers in `_shared/`.
- `supabase/migrations/` — SQL schema, RLS policies and seed functions. Policies are the source of truth for access control.

## Conventions & invariants

- **Never commit secrets.** `.env` is ignored; only `.env.example` belongs in Git. The browser only ever gets `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; the service-role key exists only in edge-function runtime env.
- **Access control is RLS + server checks**, never client-side role checks alone. Privileged edge functions deploy with `verify_jwt = false` and validate the caller via `supabase/functions/_shared/admin.ts`.
- Public write paths (contact, testimonials, analytics) go through edge functions that validate and cap input; do not add anonymous INSERT grants.
- Path alias `@/` maps to `src/`.
- Keep changes consistent with surrounding patterns; preserve existing features and uncommitted work.

## Testing

There is currently no automated test suite configured. Verify changes with `lint`, `typecheck`, `build`, and manual checks of the affected workflow where possible. Do not claim tests passed when none exist.

## MCP

Context7 MCP is configured globally (`~/.config/opencode/opencode.json`) and project-locally in `opencode.json` (OpenCode) and `.agents/mcp_config.json` (Antigravity).

The MCP host `mcp.context7.com` is unreachable on some networks (TCP 443 times out even though `context7.com` works). When it is blocked, use the project skill `.agents/skills/find-docs/SKILL.md`, or run `npx ctx7@latest library <name> "<query>"` then `npx ctx7@latest docs <libraryId> "<query>"` directly: the CLI uses the reachable `context7.com` REST API and needs no MCP connection.
