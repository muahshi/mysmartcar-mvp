import { useEffect, useRef, useState } from 'react'
import { db, enablePush } from '../lib'
import Bi from './Bi'
import { Bell, BellOff, Car, Check, Download, Lightbulb, LogOut, MessageSquare, Plus, Send, Settings, Siren, Trash2 } from 'lucide-react'

const QUICK = ['Coming in 2 minutes / قادم خلال دقيقتين', 'Thank you, checking now / شكراً، سأتحقق الآن']
const KIND = { blocking: [Car, 'Your car is blocking someone'], window: [Lightbulb, 'Window open or lights on'], emergency: [Siren, 'Emergency or tow alert'], custom: [MessageSquare, 'New message'] }
const ago = d => {
  const m = Math.floor((Date.now() - new Date(d)) / 60000)
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : new Date(d).toLocaleString('en-AE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
let installEvent
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e })

export default function Dashboard() {
  const [cars, setCars] = useState([]), [alerts, setAlerts] = useState([]), [note, setNote] = useState('')
  const [pushOn, setPushOn] = useState(false), [confirm, setConfirm] = useState(false)
  const [owner, setOwner] = useState(null), [editing, setEditing] = useState(null), [clearing, setClearing] = useState(false)
  const [testing, setTesting] = useState(false)
  const [tab, setTab] = useState('active'), [menu, setMenu] = useState(false)
  const [sending, setSending] = useState(false), lock = useRef(false)
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone
  const ios = /iphone|ipad/i.test(navigator.userAgent)

  async function load() {
    const c = await db.from('cars').select('id, plate, status')
    const a = await db.from('alerts').select('id, car_id, kind, created_at, seen_at, resolved_at, messages(id, sender, body), notifications(channel, status)').order('created_at', { ascending: false }).limit(30)
    if (c.error || a.error) return setNote('Could not load. Check your connection.')
    setCars(c.data); setAlerts(a.data)
    const o = await db.from('owners').select('id, name, phone, whatsapp_opt_in_at, whatsapp_opt_out_at').maybeSingle()
    setOwner(o.data)
  }
  useEffect(() => {
    load()
    navigator.serviceWorker?.getRegistration().then(async r => setPushOn(!!(await r?.pushManager?.getSubscription()) && Notification.permission === 'granted'))
    const ch = db.channel('owner')
    for (const table of ['alerts', 'messages']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, load)
    ch.subscribe()
    addEventListener('focus', load)
    const timer = setInterval(load, 60000)
    return () => { clearInterval(timer); db.removeChannel(ch); removeEventListener('focus', load) }
  }, [])

  const run = async q => { const { error } = await q; if (error) setNote(error.message); await load() }
  const seen = id => db.from('alerts').update({ seen_at: new Date().toISOString() }).eq('id', id)
  const reply = async (id, body) => {
    if (lock.current) return
    lock.current = true; setSending(true)
    try {
      await run(db.from('messages').insert({ alert_id: id, sender: 'owner', body }))
      await run(seen(id))
    } finally { lock.current = false; setSending(false) }
  }
  const alertsOn = () => enablePush().then(() => { setPushOn(true); setNote('') }, e => setNote(e.message))
  const remove = async () => {
    if (!confirm) return setConfirm(true)
    const { error } = await db.rpc('delete_me')
    if (error) return setNote(error.message)
    await db.auth.signOut({ scope: 'local' })
  }
  const isLive = a => !a.resolved_at && Date.now() - new Date(a.created_at) < 2 * 3600000
  const live = alerts.filter(isLive), history = alerts.filter(a => !isLive(a))
  const unread = live.filter(a => !a.seen_at).length
  const save = async (e, car) => {
    e.preventDefault()
    const { name, plate } = e.target.elements
    const results = await Promise.all([
      db.from('cars').update({ plate: plate.value.trim() || null }).eq('id', car.id),
      db.from('owners').update({ name: name.value.trim() }).eq('id', owner.id)])
    const error = results.find(r => r.error)?.error
    if (error) return setNote('Could not save. ' + error.message)
    setEditing(null); setNote('Saved.'); load()
  }
  const clearHistory = async () => {
    if (!clearing) return setClearing(true)
    await run(db.from('alerts').delete().in('id', history.map(a => a.id)))
    setClearing(false)
  }

  const test = async () => {
    setTesting(true); setNote('Lock your phone now. The test arrives in about 8 seconds.')
    const { data, error } = await db.functions.invoke('alert', { body: { test: true } })
    setTesting(false)
    setNote(error ? 'Test failed. Wait a minute and try again.' : data.sent ? 'Test sent. If nothing appeared, check your notification settings.' : 'No phone registered. Tap Turn on alerts first.')
  }
  const addCar = e => {
    e.preventDefault()
    const id = e.target.elements.sticker.value.trim().toUpperCase()
    if (/^[A-Z0-9-]{3,20}$/.test(id) && !['APP', 'ACTIVATE'].includes(id)) location.assign('/' + id)
    else setNote('Enter the ID printed with your sticker, like DXB-002.')
  }

  const card = (a, open, Icon = KIND[a.kind][0]) => (
    <article key={a.id} className={`glass p-4 space-y-3 ${a.seen_at || !open ? 'border-white/10' : 'border-gold'}`}>
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-gold/15 p-2 text-gold"><Icon size={20} /></span>
          <div className="flex-1">
            <h2 className="font-semibold leading-snug">{KIND[a.kind][1]}</h2>
            <p className="text-xs text-white/60">{cars.length > 1 ? (cars.find(c => c.id === a.car_id)?.plate || a.car_id) + ' · ' : ''}{ago(a.created_at)}</p>
          </div>
          {a.resolved_at && <span className="rounded-full border border-green-400 px-2 py-1 text-xs text-green-300">Resolved</span>}
          {!a.seen_at && open && <span className="rounded-full bg-gold px-2 py-1 text-xs font-semibold text-navy">New</span>}
        </div>
        {a.notifications?.map(n => <p key={n.channel} className={`text-xs ${n.status === 'failed' ? 'text-red-300' : 'text-white/50'}`}>{n.channel === 'sms' ? 'SMS' : 'WhatsApp'}: {n.status}</p>)}
        {[...a.messages].sort((x, y) => x.id - y.id).map(m => <p key={m.id} dir="auto"
          className={`w-fit max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.sender === 'owner' ? 'ml-auto bg-gold text-navy' : 'bg-white/10'}`}><Bi text={m.body} /></p>)}
        {open && !a.seen_at && <button className="btn" onClick={() => run(seen(a.id))}>Mark seen</button>}
        {open && <>
          <button className="w-full rounded-xl border border-green-400/60 px-3 py-2 text-sm text-green-300" onClick={() => { const now = new Date().toISOString(); run(db.from('alerts').update({ resolved_at: now, seen_at: a.seen_at || now }).eq('id', a.id)) }}>✓ Mark resolved</button>
        <div className="grid gap-2">
          {QUICK.filter(q => !a.messages.some(m => m.sender === 'owner' && m.body === q)).map(q =>
            <button key={q} disabled={sending} onClick={() => reply(a.id, q)} className="rounded-xl border border-gold/40 px-3 py-2 text-xs disabled:opacity-50"><Bi text={q} /></button>)}
        </div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (lock.current) return; reply(a.id, e.target.m.value); e.target.reset() }}>
          <input name="m" dir="auto" required maxLength={300} placeholder="Type a reply" className="min-w-0 flex-1 rounded-xl border border-white/20 bg-navy px-3 py-2 text-sm" />
          <button disabled={sending} className="rounded-xl bg-gold px-4 text-sm font-semibold text-navy disabled:opacity-50" aria-label="Send"><Send size={16} /></button>
        </form>
        </>}
      </article>)

  const waOn = !!owner?.whatsapp_opt_in_at && !owner.whatsapp_opt_out_at
  const whatsapp = async e => {
    e.preventDefault()
    const { data, error } = await db.rpc('set_whatsapp', { enable: !waOn, number: waOn ? null : e.target.elements.phone.value.replace(/[\s-]/g, '') })
    setNote(data === 'ok' ? (waOn ? 'WhatsApp alerts are off.' : 'WhatsApp alerts are on.') : data === 'bad_phone' ? 'Enter the number like +971501234567.' : error?.message || 'Activate a sticker first.')
    load()
  }
  const on = cars.some(c => c.status === 'active')
  const status = !pushOn ? ['bg-amber-400', 'Alerts are off on this phone'] : !on ? ['bg-white/40', cars.length ? 'Paused' : 'No sticker linked yet']
    : ['bg-green-400', unread ? `${unread} new alert${unread > 1 ? 's' : ''}` : 'All clear · Receiving alerts']

  return (
    <main className="wrap !space-y-4 pb-10">
      <header className="flex items-center gap-3">
        <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl border border-gold/40" />
        <div className="flex-1"><h1 className="text-lg font-extrabold leading-tight text-gold">MySmartCar</h1><p className="text-xs text-white/50">{owner?.name}</p></div>
        <button className="glass p-3" aria-label="Settings" aria-expanded={menu} onClick={() => { setMenu(!menu); setConfirm(false) }}><Settings size={20} /></button>
      </header>

      {menu && <section className="glass p-2">
        <button className="row" onClick={alertsOn}>{pushOn ? <Bell size={18} className="text-cyan" /> : <BellOff size={18} />}{pushOn ? 'Alerts are on' : 'Turn on alerts'}</button>
        {pushOn && <button className="row" disabled={testing} onClick={test}><Send size={18} />{testing ? 'Sending test…' : 'Send test alert'}</button>}
        {owner && <form className="space-y-2 p-3 text-sm" onSubmit={whatsapp}>
          <p>WhatsApp alerts: <b>{waOn ? 'On' : 'Off'}</b></p>
          {!waOn && <>
            <input name="phone" className="field" type="tel" dir="ltr" required aria-label="WhatsApp number" placeholder="+971501234567" defaultValue={owner.phone} />
            <label className="flex gap-2 text-xs text-white/60"><input type="checkbox" required />I agree to receive alerts about my car on WhatsApp at this number, sent through Twilio. SMS may be used if WhatsApp fails. I can turn this off here or reply STOP.</label>
          </>}
          <button className={waOn ? 'w-full text-red-300' : 'btn'}>{waOn ? 'Turn off WhatsApp alerts' : 'Turn on WhatsApp alerts'}</button>
        </form>}
        <details className="p-3 text-sm"><summary className="cursor-pointer">How to enable notifications</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-white/60">
            {(ios ? ['Use iOS 16.4 or later.', 'In Safari tap Share, then Add to Home Screen. Open that icon and turn on alerts.', 'Settings > Notifications > MySmartCar: allow, including Lock Screen.', 'Check that Focus is off.']
              : ['Settings > Apps > MySmartCar or Chrome > Notifications: allow.', 'In the same app settings, set Battery to Unrestricted.', 'Check that Do Not Disturb is off.', 'Menu names differ between phones.']).map(t => <li key={t}>{t}</li>)}
          </ul>
        </details>
        <details className="p-3 text-sm"><summary className="cursor-pointer"><Plus size={16} className="inline" /> Add another car</summary>
          <form className="mt-3 flex gap-2" onSubmit={addCar}>
            <input name="sticker" className="field min-w-0" placeholder="DXB-002" aria-label="Sticker ID" required />
            <button className="rounded-xl bg-gold px-4 font-semibold text-navy">Next</button>
          </form>
        </details>
        <button className="row" onClick={() => run(db.auth.signOut())}><LogOut size={18} />Sign out</button>
        <button className="row text-red-300" onClick={remove}><Trash2 size={18} />{confirm ? 'Tap again to erase your account and data' : 'Delete my account and data'}</button>
      </section>}

      <div role="status" className="glass flex items-center gap-3 p-4">
        <span className="relative flex h-3 w-3">{status[0] === 'bg-green-400' && <span className="absolute h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />}<span className={`relative h-3 w-3 rounded-full ${status[0]}`} /></span>
        <p className="flex-1 text-sm font-semibold">{status[1]}</p>
        {!pushOn && <button className="rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-navy" onClick={alertsOn}>Turn on</button>}
      </div>
      {note && <p role="status" className="text-sm text-cyan">{note}</p>}
      {!standalone && <div className="glass flex items-center gap-3 p-3 text-sm"><Download size={18} className="text-gold" />
        <p className="flex-1">{ios ? 'Tap Share, then Add to Home Screen.' : 'Add MySmartCar to your home screen.'}</p>
        {!ios && <button className="font-semibold text-gold" onClick={() => installEvent ? installEvent.prompt() : setNote('Open the browser menu and choose Add to Home screen.')}>Install</button>}
      </div>}

      {cars.map(c => { const live_ = c.status === 'active'; return (
        <section key={c.id} className="glass space-y-3 !border-gold/30 p-4">
          <div className="flex items-center justify-between text-xs text-white/55">
            <span>{c.id} · {live_ ? 'Active' : 'Paused'}</span>
            <button role="switch" aria-checked={live_} aria-label="Sticker active" onClick={() => run(db.from('cars').update({ status: live_ ? 'paused' : 'active' }).eq('id', c.id))}
              className={`flex h-7 w-12 rounded-full p-1 transition ${live_ ? 'bg-gold justify-end' : 'bg-white/20 justify-start'}`}><span className="h-5 w-5 rounded-full bg-white" /></button>
          </div>
          <div dir="ltr" className="mx-auto flex w-full max-w-[17rem] items-stretch overflow-hidden rounded-lg border-2 border-neutral-400 bg-gradient-to-b from-white to-neutral-200 text-neutral-900 shadow-lg shadow-black/50">
            <div className="flex flex-col items-center justify-center border-r border-neutral-400 px-3 py-2 text-[10px] font-extrabold leading-tight"><span lang="ar">دبي</span><span>DUBAI</span></div>
            <p className="flex-1 self-center py-2 text-center text-3xl font-extrabold tracking-[.15em]">{c.plate || '—'}</p>
          </div>
          {editing === c.id && owner ? <form className="space-y-2" onSubmit={e => save(e, c)}>
            <label className="block text-xs text-white/60">Your name<input name="name" className="field mt-1 text-white" required maxLength={60} defaultValue={owner.name} /></label>
            <label className="block text-xs text-white/60">Car number<input name="plate" className="field mt-1 text-white" maxLength={20} defaultValue={c.plate || ''} /></label>
            <button className="btn">Save</button>
            <button type="button" className="w-full p-2 text-sm text-white/70" onClick={() => setEditing(null)}>Cancel</button>
          </form> : <button className="w-full text-xs text-cyan" onClick={() => setEditing(c.id)}>Edit name and car number</button>}
        </section>) })}

      <div role="tablist" className="glass grid grid-cols-2 gap-1 p-1">
        {[['active', 'Active', live.length], ['history', 'History', history.length]].map(([key, label, n]) =>
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-xl py-2 text-sm font-semibold transition ${tab === key ? 'bg-gold text-navy' : 'text-white/60 hover:bg-white/10'}`}>{label} ({n})</button>)}
      </div>

      {tab === 'active' ? <>
        {live.map(a => card(a, true))}
        {!live.length && <div className="glass p-8 text-center text-sm text-white/55"><Check className="mx-auto mb-2 text-green-400" />No active alerts.</div>}
      </> : <>
        {history.map(a => card(a, false))}
        {!history.length && <p className="p-6 text-center text-sm text-white/55">No history yet.</p>}
        {!!history.length && <button className="w-full p-2 text-sm text-red-300" onClick={clearHistory}>{clearing ? 'Tap again to delete history' : 'Clear history'}</button>}
        <p className="text-center text-xs text-white/40">Alerts are deleted automatically after 7 days.</p>
      </>}
    </main>)
}
