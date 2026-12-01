# DEAR YOU — Supabase setup

The existing single-page design is kept in HTML, CSS, and JavaScript. Supabase is the persistent backend; the frontend loads `supabase-js` as an ES module and uses only the project URL and publishable key. No service-role key belongs in the browser.

## 1. Create and configure a Supabase project

1. Create a Supabase project and keep its project URL and publishable/anon key handy.
2. Copy the values from `supabase/.env.example` into `supabase/supabase-config.js`:

   ```js
   window.DEAR_YOU_CONFIG = Object.freeze({
     url: "https://YOUR-PROJECT-REF.supabase.co",
     anonKey: "YOUR-PUBLISHABLE-OR-ANON-KEY",
   });
   ```

3. Keep the service-role key out of this file and all browser code. It is not required by the frontend.
4. In Supabase Auth settings, disable public sign-ups. Create administrator accounts yourself from the Supabase dashboard; public website visitors do not get an account-creation flow.

## 2. Apply the database migration

Using the Supabase CLI from this project directory:

```sh
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase db push --remote
```

The migrations create `messages`, `reports`, `admin_profiles`, the private `abuse_events` rate-limit table, and `letter_hugs`. Letter Hugs store the letter text and its paper, font, decoration, theme, review status, and featured setting. Public reads are limited to approved letters; submissions go through the server-side gateway; administrators use the existing `admin_profiles` role to review, approve, reject, delete, and feature letters. The migrations enable RLS and add the public letter table to Supabase Realtime.

If applying through the dashboard instead, paste and run `supabase/migrations/20261201000000_dear_you.sql` in the SQL Editor.

## 3. Deploy the secure message gateway

The `message-gateway` Edge Function is the only public path for creating messages, reports, and Letter Hugs. It validates content and design options, rejects email addresses and phone-number-like strings in submissions, hashes the client IP for short-lived rate limiting, prevents repeat submissions, and inserts pending content using its server-side key.

```sh
supabase secrets set ALLOWED_ORIGIN=https://YOUR-PUBLIC-SITE.example
supabase functions deploy message-gateway
```

Set `ALLOWED_ORIGIN` to the exact production site origin (scheme and hostname, without a path). For this GitHub Pages site, use `https://renz176.github.io`; `/Dear-You/` is the page path and is not part of the origin. The gateway accepts anonymous submissions, so `supabase/config.jsonc` disables the platform JWT check for this function; the gateway applies its own validation and rate limits. For local testing, temporarily set `ALLOWED_ORIGIN` to the local site's origin. The function refuses to start if its required Supabase URL or service-role key is missing.

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to hosted Edge Functions. For self-hosted or local Edge Function runtimes, configure both as server-side environment variables; never add the service-role key to the frontend or commit it.

## 4. Create an administrator

1. With public sign-ups disabled, create an administrator user in **Supabase Dashboard → Authentication → Users → Add user**.
2. The configured administrator UUID `2d0fa7ab-afa0-4729-b7f7-23e55f9c94c5` is granted access by migration `supabase/migrations/20261201000001_grant_admin_2d0fa7ab.sql`. For another administrator, copy that user's UUID and run this statement in the SQL Editor:

   ```sql
   insert into public.admin_profiles (id, role)
   values ('AUTH-USER-UUID', 'admin');
   ```

3. Sign in through the moderation section at the bottom of the site. The browser checks the profile for a useful error message, while RLS independently enforces the admin role for every protected database operation.

Never add an `admin_profiles` insert policy for `anon` or regular `authenticated` users.

## 5. Run and deploy the site

Serve this folder over HTTP(S); ES modules do not work reliably from a `file://` URL. For local preview, any static web server is sufficient, for example:

```sh
python -m http.server 4173
```

Open `http://localhost:4173`. Deploy the project folder while preserving its layout: `index.html`, `css/styles.css`, `Javascript/script.js`, and `supabase/supabase-config.js`. Keep `supabase/supabase-config.js` limited to public project settings.

## 6. Verify security and core flows

- Submit a message and confirm it is stored with `status = 'pending'`.
- As a public visitor, confirm the wall and approved-message count do not include pending or rejected rows.
- Sign in as a provisioned admin, approve a message, and confirm the wall updates through Realtime.
- Reject a message and verify it is no longer public.
- Submit a Letter Hug and verify it is stored as pending and is not publicly readable.
- As an admin, review a letter design, approve it, then confirm it appears in the Letter Hugs collection; also check reject, delete, and featured-letter controls.
- Print a letter on A4 and US Letter, and print sticky notes at 3 × 3, 4 × 4, and 5 × 5 inches.
- Report an approved message, confirm it appears in the admin report queue, and mark it reviewed.
- Test unauthorized users against the `messages`, `reports`, and `admin_profiles` tables using the Supabase API; RLS must deny moderation access.
- Test the website on a narrow phone viewport and ensure the message form, wall controls, and moderation panel remain usable.

The application cannot apply migrations, deploy Edge Functions, or validate live RLS without access to the actual Supabase project. Do not treat the project as production-ready until the setup and checks above have been completed.
