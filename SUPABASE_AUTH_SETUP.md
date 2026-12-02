# METEORA v6 — Supabase Username Authentication

## 1. Configure Supabase
1. Open your Supabase project.
2. In **SQL Editor**, run the complete `supabase/schema.sql` script.
3. In **Project Settings → API Keys**, copy the Project URL and the Publishable key (or legacy `anon` key).
4. In **Authentication → URL Configuration**, set the Site URL to your deployed Vercel URL and add these Redirect URLs:
   - `http://localhost:3000/**`
   - `https://YOUR-VERCEL-DOMAIN/**`
5. In **Authentication → Providers → Email**, keep Email provider enabled. If email confirmation is enabled, users must confirm their email before login. Configure SMTP for reliable production email delivery.

## 2. Environment variables
Copy `.env.example` to `.env.local` for local development and fill in real values:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; never use the `NEXT_PUBLIC_` prefix)
- `DEVICE_API_TOKEN`

Add the same variables in Vercel → Project → Settings → Environment Variables, then redeploy.

## 3. How username login works
Supabase Auth authenticates using the account email and password. METEORA stores a unique username in `public.meteora_profiles`; the server-side `/api/auth/username` endpoint resolves the username to the registered email, and the browser then authenticates through Supabase Auth with the password. Passwords are never stored in the profile table or localStorage.

Usernames are normalized to lowercase and must be 4–24 characters using only `a-z`, `0-9`, and `_`. Email is required at registration for Supabase confirmation and account recovery.

## 4. Test
1. Open `/register`, create an account with a valid email and username.
2. If confirmation is enabled, confirm the email using the link sent by Supabase.
3. Open `/login` and sign in with the username and password.
4. The dashboard checks the Supabase session. Logout ends the Supabase session.

## Security notes
- Never expose or commit the service-role key.
- The profile table has RLS enabled; users can read/update only their own profile.
- Username lookup is intentionally server-side and uses the service-role key. Consider adding rate limiting/CAPTCHA before public production launch to reduce username enumeration and automated login attempts.
- Existing localStorage demo accounts are not migrated. Users must register again through Supabase.
