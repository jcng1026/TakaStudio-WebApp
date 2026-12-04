# Production setup

One-time steps for the production Supabase project and Cloudflare Worker. Run commands in your own
terminal in the repository folder. Never paste passwords or keys into chats, issues or commits.

## 1. Supabase Auth settings (dashboard)

`supabase/config.jsonc` only configures the local stack, so set these in the production dashboard:

- **Authentication → Sign In / Providers → Email:** turn **off** "Allow new users to sign up". Only the
  Owner creates admin accounts.
- **Authentication → Policies (password):** minimum length **12**.
- **Authentication → URL Configuration:** Site URL = the Worker's address, e.g.
  `https://takastudio-webapp.<your-subdomain>.workers.dev`.

## 2. Email for sign-in codes (Gmail)

1. On the Google account that will send the codes, turn on 2-Step Verification, then create an
   **App password** (Google Account → Security → App passwords).
2. Link the CLI to the project and set the function's secrets:

   ```sh
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase secrets set SMTP_HOST=smtp.gmail.com SMTP_PORT=465 SMTP_SECURE=true \
     SMTP_USER=<gmail-address> "SMTP_FROM=Studio admin <gmail-address>" \
     ALLOWED_ORIGIN=https://takastudio-webapp.<your-subdomain>.workers.dev
   npx supabase secrets set SMTP_PASS   # prompts for the app password; it never appears in history
   ```

   If `secrets set SMTP_PASS` does not prompt on your CLI version, put `SMTP_PASS=...` in a file outside
   the repository and run `npx supabase secrets set --env-file <that file>`, then delete the file.

3. Deploy the function: `npx supabase functions deploy login-code`

## 3. Database

Follow the release gate in `CLAUDE.md`, then run the **Deploy database migrations** workflow
(Actions → Run workflow). It applies every migration not yet on production.

## 4. The Owner account

1. **Authentication → Users → Add user:** Taka's email and a strong password, with **Auto Confirm User** on.
2. **SQL Editor:**

   ```sql
   insert into public.admins (user_id, role, display_name)
   select id, 'owner', 'Taka' from auth.users where email = '<taka-email>';
   ```

## 5. Logo

**Storage → media:** create a folder `brand` and upload `logo-white.png` (the logo on its white disc).
Until then the header shows only the wordmark.

## 6. Check it

1. Open `/admin` on the Worker address, sign in with the Owner account and confirm the 6-digit code
   arrives by email. This is the first real test of Gmail on port 465 from Supabase Edge Functions
   (ports 25 and 587 are blocked there). If the code never arrives, check
   **Edge Functions → login-code → Logs**; the fallback is an HTTPS email API that needs no domain.
2. Add a theme with a photo and a promotion, and check both on the public site.

## 7. Enquiries (Phase 2)

1. **Captcha (Cloudflare Turnstile).** Cloudflare dashboard → Turnstile → Add widget: hostname = the
   Worker's address (without `https://`), mode **Managed**. It gives a public **site key** and a
   **secret key**.
2. **Secret for the Edge Function** (prompts for the value, so it stays out of your history):

   ```sh
   npx supabase secrets set TURNSTILE_SECRET_KEY
   ```

3. **Site key for the app:** Workers Builds → Settings → **Build** variables:
   `VITE_TURNSTILE_SITE_KEY=<site key>`. Without it the form says "The captcha is not set up" and
   nobody can send an enquiry. Then trigger a new build.
4. **Deploy the function.** Visitors are not signed in, so it runs without a Supabase login
   (`verify_jwt = false`, set in `supabase/config.jsonc`; the captcha is its gate):

   ```sh
   npx supabase functions deploy enquiry-submit --no-verify-jwt
   ```

5. **Database:** run the **Deploy database migrations** workflow (release gate first). This adds the
   enquiry tables, the private `uploads` bucket, the opening hours (10:00–22:00), the payment deadline
   (48 hours), the version 1 booking terms and privacy notice, and the Instagram message templates.
   Until the settings page exists (Phase 5), change them in the SQL Editor, for example:

   ```sql
   update public.studio_settings set opens_at = '11:00', closes_at = '21:00';
   insert into public.terms_versions (kind, version, body) values ('terms', 2, '<new text>');
   update public.message_templates set body = '<new text>' where key = 'approved';
   ```

   A new terms version applies to new enquiries only; each enquiry keeps the version it accepted.

6. **Check it:** send an enquiry from a phone, open its status link, then approve it in `/admin` and
   confirm the status page shows the total and deadline. `public/_headers` already allows Turnstile
   (`challenges.cloudflare.com`) in the Content Security Policy; if the captcha box stays empty, check
   the browser console for a CSP error.

## 8. Payments (Phase 3)

1. **Deploy the receipt function.** Customers are not signed in; their status link is the key
   (`verify_jwt = false` in `supabase/config.jsonc`):

   ```sh
   npx supabase functions deploy payment-proof --no-verify-jwt
   ```

2. **Database:** run the **Deploy database migrations** workflow (release gate first). This adds
   charges, receipts, cancellation, extensions, the `reserved` and `cancelled` message templates and
   the expiry job (pg_cron, every minute). Check the job is scheduled:

   ```sql
   select jobname, schedule from cron.job;           -- expire-overdue, * * * * *
   ```

   `/health` shows when the job last ran; the admin Approved tab has **Expire overdue now** if it stops.
   Approvals made before this migration get their booking charge during the migration.

3. **Studio address** (shown to customers only while their booking is Reserved, until 24 hours after
   it ends). Until the settings page exists (Phase 5), set it in the SQL Editor:

   ```sql
   update private.studio_details
   set address = '<full address>',
       arrival_instructions = '<lift, unit, parking, bell>',
       maps_url = 'https://maps.app.goo.gl/<link>';
   ```

4. **DuitNow QR.** Save the QR as a WebP or PNG, give it a long random name (16+ letters and digits, so
   it cannot be guessed), then Storage → `media` → create folder `payment` → upload it. Then:

   ```sql
   update private.studio_details set payment_qr_path = 'payment/<random-name>.webp';
   ```

   Until both are set, the enquiry list shows a setup warning and the status page asks customers to
   message the studio (EC-04); approval still works.

5. **Check it:** approve a test enquiry, open its status link on a phone, scan the QR, upload a
   screenshot, then in `/admin` → **To check** mark it paid. The status page should show Reserved and
   the address. Cancel the test booking afterwards (it keeps a paid charge; nothing is refunded).

## 9. Calendar and direct links (Phase 4)

1. **Database:** run the **Deploy database migrations** workflow (release gate first). This adds time
   blocks, direct enquiry and reservation links, the public availability function, the
   `enquiry_link` and `reservation_link` message templates, and default link lifetimes (7 days for
   enquiry links, 48 hours for reservation links; change them in `public.studio_settings` until the settings
   page exists).

2. **Redeploy the enquiry function.** It now accepts a link token, so link forms reserve or skip the
   review checks the link allows:

   ```sh
   npx supabase functions deploy enquiry-submit --no-verify-jwt
   ```

3. **Check it:** in `/admin` → **Direct links**, make a reservation link for a test time and open it in
   a private window. Sending it should show Reserved with the booking to pay; the public calendar should
   show the time as taken. In **Calendar**, block an hour and check the public calendar shows it taken,
   then remove the block. In **Availability image**, download this month and check it opens as a
   1080 × 1350 PNG. Cancel the test booking afterwards.
