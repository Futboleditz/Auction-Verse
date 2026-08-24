# AuctionVerse

AuctionVerse is a React/Vite fantasy sports auction and draft application backed by Supabase Auth, Postgres, Realtime, and Edge Functions.

## Local development

Prerequisites: Node.js.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
3. Set only the public browser values in `.env.local`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (Supabase publishable/anon key)
4. Run:
   ```bash
   npm run dev
   ```

The app intentionally fails fast if either required browser variable is missing. Never place a Supabase service-role key, provider API key, OAuth client secret, database password, or cron token in a `VITE_*` variable.

## Server-side secrets

Football provider keys, service-role credentials, and internal cron tokens belong only in Supabase Edge Function secrets / server-side configuration. They must never be committed to this repository or returned to the browser.

## Security notes

- Supabase Row Level Security is required for all application tables.
- Public football competition/fixture/team catalog data is intentionally readable by guests; private league and manager data is not.
- Authentication is handled by Supabase Auth. AuctionVerse does not store plaintext passwords or password hashes itself.
- Local `.env*` files are ignored by git except `.env.example`.
- Production security headers are configured in `vercel.json`.

### Git history warning

Removing a credential from the current source tree does **not** remove it from existing Git history. If any private API key, service-role key, OAuth secret, database credential, or other private token was ever committed, rotate/revoke that value immediately and then clean the repository history with an appropriate history-rewrite process. Public Supabase publishable/anon keys are designed to be exposed to clients, but they still rely on correct RLS policies for safety.
