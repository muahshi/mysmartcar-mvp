import { useEffect, useRef, useState } from 'react'
import { db, enablePush } from '../lib'

const QUICK = ['Coming in 2 minutes / قادم خلال دقيقتين', 'Thank you, checking now / شكراً، سأتحقق الآن']
const KIND = { blocking: ['🚗', 'Your car is blocking someone'], window: ['🪟', 'Window open or lights on'], emergency: ['🚨', 'Emergency or tow alert'], custom: ['💬', 'New message'] }
const ago = d => {
  const m = Math.floor((Date.now() - new Date(d)) / 60000)
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : new Date(d).toLocaleString('en-AE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
let installEvent
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e })

export default function Dashboard() {
  const [cars, setCars] = useState([]), [alerts, setAlerts] = useState([]), [note, setNote] = useState('')
  const [pushOn, setPushOn] = useState(false), [confirm, setConfirm] = useState(false)
  const [sending, setSending] = useState(false), lock = useRef(false)
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone
  const ios = /iphone|ipad/i.test(navigator.userAgent)

  async function load() {
    const c = await db.from('cars').select('id, plate, status')
    const a = await db.from('alerts').select('id, car_id, kind, created_at, seen_at, messages(id, sender, body)').order('created_at', { ascending: false }).limit(30)
    if (c.error || a.error) return setNote('Could not load. Check your connection.')
    setCars(c.data); setAlerts(a.data)
  }
  useEffect(() => {
    load()
    navigator.serviceWorker?.getRegistration().then(async r => setPushOn(!!(await r?.pushManager?.getSubscription()) && Notification.permission === 'granted'))
    const ch = db.channel('owner')
    for (const table of ['alerts', 'messages']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, load)
    ch.subscribe()
    addEventListener('focus', load)
    return () => { db.removeChannel(ch); removeEventListener('focus', load) }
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
  const unread = alerts.filter(a => !a.seen_at).length

  return (
    <main className="wrap !space-y-4 pb-10">
      <header className="flex items-center gap-3">
        <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl border border-gold/40" />
        <div className="flex-1">
          <h1 className="text-xl font-extrabold text-gold leading-tight">MySmartCar</h1>
          <p className="text-xs text-white/60">{unread ? `${unread} new alert${unread > 1 ? 's' : ''}` : 'All clear'}</p>
        </div>
        <button onClick={alertsOn} className={`rounded-full border px-3 py-2 text-xs ${pushOn ? 'border-cyan/50 text-cyan' : 'border-red-300 text-red-300'}`}>
          {pushOn ? '● Alerts on' : '○ Alerts off'}
        </button>
      </header>

      {!pushOn && <button className="btn" onClick={alertsOn}>Turn on alerts</button>}
      {!standalone && <section className="rounded-2xl border border-white/10 bg-panel p-3 text-sm flex items-center gap-3">
        <p className="flex-1">{ios ? 'Tap Share, then Add to Home Screen.' : 'Add MySmartCar to your home screen.'}</p>
        {!ios && <button className="rounded-lg bg-gold px-3 py-2 font-semibold text-navy" onClick={() => installEvent ? installEvent.prompt() : setNote('Open the browser menu and choose Add to Home screen.')}>Install</button>}
      </section>}
      {note && <p role="status" className="text-sm text-cyan">{note}</p>}

      {cars.map(c => { const on = c.status === 'active'; return (
        <section key={c.id} className="rounded-2xl border border-gold/40 bg-gradient-to-br from-panel to-navy p-4 flex items-center gap-3">
          <div className="flex-1">
            <p className="text-2xl font-extrabold tracking-wide">{c.plate || c.id}</p>
            <p className="text-xs text-white/60">Sticker {c.id} · {on ? 'Receiving alerts' : 'Paused'}</p>
          </div>
          <button role="switch" aria-checked={on} aria-label="Sticker active" onClick={() => run(db.from('cars').update({ status: on ? 'paused' : 'active' }).eq('id', c.id))}
            className={`flex h-8 w-14 rounded-full p-1 ${on ? 'bg-gold justify-end' : 'bg-white/20 justify-start'}`}>
            <span className="h-6 w-6 rounded-full bg-white" />
          </button>
        </section>) })}

      {!alerts.length && <p className="rounded-2xl border border-dashed border-white/20 p-6 text-center text-sm text-white/60">No alerts yet. Scan your sticker from another phone to test.</p>}

      {alerts.map(a => <article key={a.id} className={`rounded-2xl bg-panel p-4 space-y-3 border ${a.seen_at ? 'border-white/10' : 'border-gold'}`}>
        <div className="flex items-start gap-3">
          <span className="text-2xl" aria-hidden="true">{KIND[a.kind][0]}</span>
          <div className="flex-1">
            <h2 className="font-semibold leading-snug">{KIND[a.kind][1]}</h2>
            <p className="text-xs text-white/60">{ago(a.created_at)}</p>
          </div>
          {!a.seen_at && <span className="rounded-full bg-gold px-2 py-1 text-xs font-semibold text-navy">New</span>}
        </div>
        {[...a.messages].sort((x, y) => x.id - y.id).map(m => <p key={m.id} dir="auto"
          className={`w-fit max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.sender === 'owner' ? 'ml-auto bg-gold text-navy' : 'bg-white/10'}`}>{m.body}</p>)}
        {!a.seen_at && <button className="btn" onClick={() => run(seen(a.id))}>Mark seen</button>}
        <div className="grid gap-2">
          {QUICK.filter(q => !a.messages.some(m => m.sender === 'owner' && m.body === q)).map(q =>
            <button key={q} disabled={sending} onClick={() => reply(a.id, q)} className="rounded-xl border border-gold/40 px-3 py-2 text-xs disabled:opacity-50">{q}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (lock.current) return; reply(a.id, e.target.m.value); e.target.reset() }}>
          <input name="m" dir="auto" required maxLength={300} placeholder="Type a reply" className="min-w-0 flex-1 rounded-xl border border-white/20 bg-navy px-3 py-2 text-sm" />
          <button disabled={sending} className="rounded-xl bg-gold px-4 text-sm font-semibold text-navy disabled:opacity-50">Send</button>
        </form>
      </article>)}

      <footer className="pt-4 text-center text-sm space-y-3">
        <button className="block w-full text-white/70" onClick={() => run(db.auth.signOut())}>Sign out</button>
        <button className="block w-full text-red-300" onClick={remove}>{confirm ? 'Tap again to erase your account and data' : 'Delete my account and data'}</button>
      </footer>
    </main>)
}
