# MySmartCar
## Setup
1. Supabase: run `supabase/migrations/001_init.sql`, then add stickers (see end of file).
2. Auth > Email Templates > Magic Link: include `{{ .Token }}` so users get a code. Set up custom SMTP for production.
3. `npx web-push generate-vapid-keys`
4. `supabase secrets set VAPID_PUBLIC_KEY=.. VAPID_PRIVATE_KEY=.. CRON_SECRET=..`
5. `supabase functions deploy alert --no-verify-jwt`, then run `supabase/cron.sql`.
6. Vercel: set the three variables in `.env.example`, deploy.

## Phases
1. This MVP. Test on a real iPhone and Android.
2. CAPTCHA on the scanner, privacy policy page, Arabic owner screens, sticker batch generator.
3. WhatsApp Cloud API fallback with an approved template.
