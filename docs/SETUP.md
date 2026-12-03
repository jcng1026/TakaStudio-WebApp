# Production setup (Phase 1)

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
(Actions → Run workflow). It applies the Phase 1 migrations.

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
