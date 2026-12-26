// supabase functions deploy alert --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
webpush.setVapidDetails('mailto:support@mysmartcar.ae', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' }
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: cors })
const TITLES: Record<string, string> = { blocking: 'Your car is blocking someone · سيارتك تحجب سيارة',
  window: 'Window open or lights on · النافذة أو الأنوار', emergency: 'Emergency / tow alert · طوارئ أو سحب', custom: 'New message · رسالة جديدة' }

async function push(userId: string, id: string, title: string, body: string) {
  const { data } = await db.from('push_subscriptions').select('endpoint, subscription').eq('user_id', userId)
  await Promise.all((data ?? []).map((s) =>
    webpush.sendNotification(s.subscription, JSON.stringify({ title, body, tag: id }), { urgency: 'high', TTL: 600 })
      .catch(async (e) => { if ([404, 410].includes(e.statusCode)) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint) })))
}

async function sweep() {
  const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString()
  const { data } = await db.from('alerts').update({ escalated_at: new Date().toISOString() })
    .is('seen_at', null).is('escalated_at', null).in('kind', ['blocking', 'emergency'])
    .lt('created_at', ago(60)).gt('created_at', ago(900)).select('id, kind, cars(owner_id)')
  for (const a of data ?? []) {
    const owner = (a as any).cars.owner_id
    await push(owner, a.id, 'Reminder: ' + TITLES[a.kind], 'Open MySmartCar and tap Seen')
    // Placeholder: WhatsApp fallback. Send only the owner id; your webhook looks up the phone.
    if (env('FALLBACK_WEBHOOK_URL')) await fetch(env('FALLBACK_WEBHOOK_URL'), { method: 'POST', body: JSON.stringify({ owner, alert: a.id }) })
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const b = await req.json().catch(() => ({}))
  if (b.sweep) {
    if (!env('CRON_SECRET') || req.headers.get('x-cron-secret') !== env('CRON_SECRET')) return json({ error: 'denied' }, 401)
    await sweep(); return json({ ok: true })
  }
  const { data, error } = await db.rpc('post_scan', { code: b.code ?? null, k: b.kind ?? 'custom', msg: b.message ?? null, tok: b.token ?? null }).single()
  if (error) return json({ error: error.message }, 400)
  const r = data as any
  await push(r.owner_id, r.alert_id, TITLES[r.kind], b.message?.slice(0, 120) || 'Tap to reply')
  return json({ token: r.token })
})
