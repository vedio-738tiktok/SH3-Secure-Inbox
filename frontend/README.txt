# SH3 Secure Inbox — Supabase connection

## Files
- `index.html`: existing SH3 page, updated to submit text-only messages.
- `config.js`: Supabase project URL and Publishable key.
- `app.js`: browser-side form submission to `public.inbox_messages`.

## GitHub upload
Upload/replace these three files inside the repository's `frontend/` folder:
- `frontend/index.html`
- `frontend/config.js`
- `frontend/app.js`

Keep the existing GitHub Pages workflow that publishes the `frontend` folder.

## Security status — important
The Publishable key is intended for browser use. Do not add a Supabase Secret key or `service_role` key to these files.

The current SQL setup allows anonymous INSERT only and denies anonymous SELECT/UPDATE/DELETE through grants and RLS. Verify that RLS remains enabled and the `Public can submit inbox messages` policy is present.

This browser-only version includes a basic honeypot and a client-side cooldown. Those are not strong anti-spam controls because a determined client can bypass them. Before publicly promoting the form, add server-side rate limiting and CAPTCHA verification (for example, through a Supabase Edge Function) and test the full flow. Telegram notifications and an admin inbox are not included yet.

## Test
After deployment, send one harmless test message. In Supabase Table Editor, confirm one new row appears in `inbox_messages`. Do not test with sensitive personal information.
