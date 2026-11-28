# Supabase setup for sign-in (MY-42)

The workshop uses Supabase Auth for invite-only accounts. Nobody can sign up; Myke registers every student in the Director's Office.

## One-time setup (Myke)

1. **Vercel → Settings → Environment Variables** (Production and Preview):
   - `SUPABASE_URL` — `https://<project-ref>.supabase.co`
   - `SUPABASE_ANON_KEY` — the publishable (anon) key
   - `SUPABASE_SERVICE_ROLE_KEY` — the secret (service role) key. Server only; never paste it anywhere else.
   - Remove `FAMILY_PASSWORD` once sign-in works.
2. **Supabase → Authentication → Sign In / Providers:** Email on. Turn **off** "Allow new users to sign up".
3. **Supabase → Authentication → URL Configuration:** Site URL `https://myclaudelab.com`.
4. **Supabase → Authentication → Emails → SMTP:** set up a custom sender (for example Resend or Postmark). Supabase's built-in sender is rate-limited and meant for testing.
5. **Supabase → Authentication → Emails → Reset password** template: make the link
   `{{ .SiteURL }}/__reset?token_hash={{ .TokenHash }}&type=recovery`
6. **SQL editor:** run `migrations/001_profiles.sql`.
7. Create your own user (Authentication → Users → Add user, auto-confirm on), then run `bootstrap-director.sql` with your email filled in. You can now open the Director's Office.

## How it works

- `middleware.js` guards every path. Sign-in, first-time password change, forgot and reset pages are served from there.
- Sessions are two HttpOnly cookies: `cw_at` (access token, about an hour) and `cw_rt` (refresh token, 30 days).
- The first-sign-in flag and the role live in each user's `app_metadata`, which only the server can change.
- `api/admin/users.js` (Director only) registers, lists, disables and re-enables students.
- Initial passwords go straight to Supabase Auth. They are never stored in our tables, logged or sent back.
- A disabled student can't sign in again; a session already open ends within the hour.
