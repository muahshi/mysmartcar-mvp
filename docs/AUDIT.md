# Audit (first pass)

| Severity | Issue | State |
|---|---|---|
| Critical | VAPID private key and CRON secret were shared in chat | Rotate before launch |
| Critical | No Privacy Policy or Terms | Open; needs legal review (UAE PDPL, data held in Mumbai, sent via Twilio) |
| High | Repo behind live database (rate limit, resolve) | Fixed: 003_live_sync.sql |
| High | Repo `alert` function older than the deployed one. Do NOT redeploy it from the repo | Open |
| High | Domain mysmartcar.ae not connected | Owner action |
| High | No CAPTCHA; IP limit can be bypassed | Open |
| High | No automated tests | Open |
| Medium | Sticker PIN lockout can be triggered by others | Open |
| Medium | Login email uses a personal Gmail | Open |
| Medium | Push reminder is marked sent even if delivery fails | Open |
| Low | Stray empty file public/sweet.js | Delete |

Working in manual testing: activation, login, push, scan alert, reply, reminder.
Not built: damage category, full Arabic owner screens, website, payments, orders, admin, vehicle types, fleets.
