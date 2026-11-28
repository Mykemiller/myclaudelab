# The Curiosity Workshop (myclaudelab.com)

A family-only learning site for Claude. Static HTML, CSS and vanilla JS with no build step, hosted on Vercel.

## Where things live

- `index.html` page shell, `styles.css` all styles, `app.js` all behavior.
- `content/*.json` every word a visitor reads. Rules and schemas: `content/README.md`. Read it before adding or editing content.
- `img/v2/` workshop scenes (`name.webp` large, `name-s.webp` small).
- `middleware.js` the invite-only sign-in gate (Supabase Auth). Setup and environment variables: `supabase/README.md`.
- `api/me.js` who is signed in; `api/admin/users.js` the Director's roster (Director only); `api/_lib/supa.js` shared auth helpers.
- `supabase/` SQL migrations and setup notes.
- `api/director.js` hands out fresh links to the Lab Director's private HeyGen clips when `HEYGEN_API_KEY` is set.

## Rules that prevent real mistakes

- Never push to `main`: every push there goes live. Use a branch and a pull request; Myke merges.
- Content changes go in JSON, not in `app.js`.
- Only describe Claude features you verified on an official Anthropic page, and cite it.
- Keep secrets out of the repo. Keys and passwords belong in Vercel environment variables.
- Progress is still stored in the browser (`localStorage` key `cw:v3`), one record per account under `u:<account id>`, until MY-4 moves it to Supabase. Don't rename that key without a migration.
- Never store, log or return a password. Initial passwords go straight to Supabase Auth.
- Previews are behind sign-in, so test locally: serve the folder and load it in a headless browser at desktop and phone widths, with and without reduced motion.
