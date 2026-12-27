# Twilio setup

Status: code deployed. Nothing is sent until the secrets below exist. Production WhatsApp is NOT verified.

## Sandbox test (do this first)
1. Console > Messaging > Try it out > Send a WhatsApp message. From your phone send the shown `join <word>` to the sandbox number.
2. In Sandbox settings set "When a message comes in" to
   `https://qrupnbwvnsfntdzfeaxq.supabase.co/functions/v1/whatsapp?a=inbound` (POST).
3. Supabase > Edge Functions > Secrets:

| Name | Value |
|---|---|
| TWILIO_ACCOUNT_SID | Console home |
| TWILIO_AUTH_TOKEN | Console home (only in Supabase) |
| TWILIO_WHATSAPP_FROM | whatsapp:+14155238886 (confirm in Console) |
| TWILIO_WEBHOOK_URL | the inbound URL above, exactly |
| TWILIO_STATUS_CALLBACK_URL | https://qrupnbwvnsfntdzfeaxq.supabase.co/functions/v1/whatsapp?a=status |
| APP_URL | https://mysmartcar-mvp.vercel.app |

Optional: TWILIO_MESSAGING_SERVICE_SID, TWILIO_CONTENT_SID, TWILIO_SMS_FROM.

4. App > Settings > Turn on WhatsApp alerts. Scan the sticker from another phone.
The sandbox only reaches numbers that joined, and free text only works within 24 hours of their last message.

## Production
1. Upgrade the Twilio account.
2. Console > Messaging > Senders > WhatsApp senders: register a number and link your Meta Business account. Meta may ask for business verification and documents.
3. Content Template Builder: create a **Utility** text template and submit it for WhatsApp approval:
   `MySmartCar alert for vehicle {{1}}: {{2}}. Open your dashboard: {{3}} . Reply STOP to turn off these messages.`
4. Set TWILIO_CONTENT_SID (HX…) and TWILIO_WHATSAPP_FROM to the approved sender.

## SMS fallback
UAE SMS needs a registered sender ID, and new registrations have been reported paused. Ask Twilio support before relying on it. Leave TWILIO_SMS_FROM unset until approved.
