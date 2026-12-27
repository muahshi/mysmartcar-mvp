// supabase functions deploy whatsapp --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'
const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
const LABEL: Record<string, string> = {
  blocking: 'Your car is blocking someone / سيارتك تحجب سيارة',
  window: 'Window open or lights on / النافذة مفتوحة أو الأنوار مضاءة',
  emergency: 'Emergency or towing alert / تنبيه طوارئ أو سحب',
  custom: 'New message / رسالة جديدة',
}
const twiml = (msg = '') => new Response(`<Response>${msg && `<Message>${msg}</Message>`}</Response>`, { headers: { 'Content-Type': 'text/xml' } })
const set = (id: number, v: Record<string, unknown>) => db.from('notifications').update({ ...v, updated_at: new Date().toISOString() }).eq('id', id)
const sms = (alert_id: string) => env('TWILIO_SMS_FROM')
  ? db.from('notifications').upsert({ alert_id, channel: 'sms' }, { onConflict: 'alert_id,channel', ignoreDuplicates: true }) : null

async function signed(req: Request, url: string, p: URLSearchParams) {
  if (!env('TWILIO_AUTH_TOKEN') || !url) return false
  const data = url + [...p.keys()].sort().map((k) => k + p.get(k)).join('')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env('TWILIO_AUTH_TOKEN')), { name: 'HMAC', hash: 'SHA-1' }, false, ['verify'])
  try {
    const sig = Uint8Array.from(atob(req.headers.get('x-twilio-signature') ?? ''), (c) => c.charCodeAt(0))
    return await crypto.subtle.verify('HMAC', key, sig, new TextEncoder().encode(data))
  } catch { return false }
}

async function send(n: any) {
  const wa = n.channel === 'whatsapp'
  const sid = env('TWILIO_ACCOUNT_SID'), service = env('TWILIO_MESSAGING_SERVICE_SID')
  const from = env(wa ? 'TWILIO_WHATSAPP_FROM' : 'TWILIO_SMS_FROM')
  const fail = async (error: string) => { await set(n.id, { status: 'failed', error }); if (wa) await sms(n.alert_id) }
  if (!sid || !env('TWILIO_AUTH_TOKEN') || !(from || (wa && service))) return fail('not_configured')
  const link = env('APP_URL') + '/app'
  const p = new URLSearchParams({ To: (wa ? 'whatsapp:' : '') + n.phone })
  if (wa && service) p.set('MessagingServiceSid', service); else p.set('From', from)
  if (wa && env('TWILIO_CONTENT_SID')) {
    p.set('ContentSid', env('TWILIO_CONTENT_SID'))
    p.set('ContentVariables', JSON.stringify({ 1: n.plate, 2: LABEL[n.kind], 3: link }))
  } else p.set('Body', `MySmartCar ${n.plate}: ${LABEL[n.kind]}. ${link}`)
  if (env('TWILIO_STATUS_CALLBACK_URL')) p.set('StatusCallback', env('TWILIO_STATUS_CALLBACK_URL'))
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST', body: p, headers: { Authorization: 'Basic ' + btoa(`${sid}:${env('TWILIO_AUTH_TOKEN')}`) } })
    const d = await res.json()
    if (res.ok) return set(n.id, { status: 'sent', sid: d.sid, error: null })
    // Retry only when Twilio clearly did not accept the message
    if ((res.status === 429 || res.status >= 500) && n.attempts < 3)
      return set(n.id, { status: 'retrying', error: String(d.code ?? res.status), next_try_at: new Date(Date.now() + n.attempts * 60000).toISOString() })
    return fail(String(d.code ?? res.status))
  } catch (e) {
    console.error('twilio request failed', n.id, (e as Error).name)
    return fail('network')
  }
}

async function dispatch() {
  for (let round = 0; round < 2; round++) { // second round sends any SMS fallback just queued
    const { data, error } = await db.rpc('claim_notifications')
    if (error) return console.error('claim', error.message)
    if (!data?.length) return
    await Promise.all(data.map(send))
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 })
  const route = new URL(req.url).searchParams.get('a')
  if (route === 'dispatch') {
    const { data } = await db.from('app_secrets').select('value').eq('name', 'dispatch').single()
    if (!data || req.headers.get('x-dispatch-secret') !== data.value) return new Response('denied', { status: 401 })
    await dispatch(); return Response.json({ ok: true })
  }
  const p = new URLSearchParams(await req.text())
  const url = env(route === 'status' ? 'TWILIO_STATUS_CALLBACK_URL' : 'TWILIO_WEBHOOK_URL')
  if (!(await signed(req, url, p))) return new Response('bad signature', { status: 403 })
  if (route === 'status') {
    const s = p.get('MessageStatus') ?? ''
    const status = ['delivered', 'read'].includes(s) ? 'delivered' : ['failed', 'undelivered'].includes(s) ? 'failed' : s === 'sent' ? 'sent' : null
    if (status) {
      const { data } = await db.from('notifications').update({ status, error: p.get('ErrorCode'), updated_at: new Date().toISOString() })
        .eq('sid', p.get('MessageSid')).neq('status', 'delivered').select('alert_id, channel')
      if (status === 'failed' && data?.[0]?.channel === 'whatsapp') { await sms(data[0].alert_id); await dispatch() }
    }
    return twiml()
  }
  const phone = (p.get('From') ?? '').replace('whatsapp:', '')
  const word = (p.get('Body') ?? '').trim().toUpperCase()
  const now = new Date().toISOString()
  if (['STOP', 'UNSUBSCRIBE', 'إيقاف'].includes(word)) {
    await db.from('owners').update({ whatsapp_opt_out_at: now }).eq('phone', phone)
    return twiml('MySmartCar alerts are off. Reply START to turn them on. تم إيقاف التنبيهات.')
  }
  if (word === 'START') {
    await db.from('owners').update({ whatsapp_opt_out_at: null }).eq('phone', phone).not('whatsapp_opt_in_at', 'is', null)
    return twiml('MySmartCar alerts are on. تم تفعيل التنبيهات.')
  }
  return twiml('Open MySmartCar to reply to an alert. Send STOP to turn off messages.')
})
