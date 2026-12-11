# Deployment

Production target: **Vercel** (frontend) + **Supabase** (database, auth, edge functions).

## 1. Vercel frontend

Project settings for this repository:

| Setting | Value |
| --- | --- |
| Framework Preset | Vite |
| Root Directory | `.` (the folder containing `package.json`) |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Environment variables (Project → Settings → Environment Variables):

```
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PROJECT_ID
```

`vercel.json` already configures the SPA rewrite. Without it, routes such as
`/admin`, `/admin/login` and `/services` return 404 on refresh.

### “Selected repository already has an installed connection to a project”

A Git repository can be connected to only one Vercel project at a time.

- Use the existing project: open it in the Vercel dashboard, confirm
  **Settings → Git**, then redeploy.
- Or disconnect it first: old project → **Settings → Git → Disconnect**, then
  import the repository again.

### Deploy

- Push to the branch connected to the Vercel project, or
- Run locally:

```powershell
npx vercel login
npx vercel --prod
```

Never commit `.env`; only `.env.example` belongs in Git.

## 2. Supabase backend

Requires a Supabase account with Owner/Admin access to the project and the
database password.

```powershell
npx supabase db push --remote --yes
npx supabase functions deploy --remote --yes --use-api
```

- `20261210000001_repair_services_anon_read.sql` fixes the public `services`
  read policy (it currently returns 401 to anonymous visitors).
- Create the admin account in Supabase Auth, then grant it an admin role in
  `admin_users` (see the migrations).

## 3. Verify after deploying

- `/` loads the portfolio.
- `/admin/login` loads the admin sign-in page.
- Admin sign-in works; a non-admin account cannot open admin data.
- The Contact form creates a row in `contact_messages`.
- Services and Skills load real rows (no 401 in the browser console).
