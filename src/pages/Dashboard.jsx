import { useEffect, useRef, useState } from 'react'
import { db, enablePush } from '../lib'

const QUICK = ['Coming in 2 minutes / قادم خلال دقيقتين', 'Thank you, checking now / شكراً، سأتحقق الآن']
let installEvent
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e })

export default function Dashboard() {
  const [cars, setCars] = useState([]), [alerts, setAlerts] = useState([]), [note, setNote] = useState('')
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
    const ch = db.channel('owner')
    for (const table of ['alerts', 'messages']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, load)
    ch.subscribe()
    addEventListener('focus', load)
    return () => { db.removeChannel(ch); removeEventListener('focus', load) }
  }, [])
  const run = async q => { const { error } = await q; if (error) setNote(error.message); load() }
  const seen = id => db.from('alerts').update({ seen_at: new Date().toISOString() }).eq('id', id)
  const reply = async (id, body) => {
    if (lock.current) return false
    lock.current = true; setSending(true)
    try {
      await run(db.from('messages').insert({ alert_id: id, sender: 'owner', body }))
      await run(seen(id))
    } finally { lock.current = false; setSending(false) }
  }

  return (
    <main className="wrap">
      <h1 className="text-2xl font-extrabold text-gold">MySmartCar</h1>
      {!standalone && <section className="rounded-xl bg-panel p-3 text-sm space-y-2">
        <p>{ios ? 'In Safari, tap Share, then Add to Home Screen. Open the new icon, sign in again and enable alerts.' : 'Install the app so alerts reach you. In Chrome, open the menu and choose Add to Home screen.'}</p>
        {!ios && <button className="btn" onClick={() => installEvent?.prompt()}>Install app</button>}
      </section>}
      <button className="btn" onClick={() => enablePush().then(() => setNote('Alerts are on for this phone.'), e => setNote(e.message))}>Enable alerts</button>
      <p role="status" className="text-cyan">{note}</p>
      {cars.map(c => <button key={c.id} className="alt" onClick={() => run(db.from('cars').update({ status: c.status === 'active' ? 'paused' : 'active' }).eq('id', c.id))}>
        {c.id} {c.plate}: {c.status}. Tap to {c.status === 'active' ? 'pause' : 'resume'}.</button>)}
      {!alerts.length && <p className="text-white/60">No alerts yet. Scan your sticker from another phone to test.</p>}
      {alerts.map(a => <article key={a.id} className="rounded-xl bg-panel p-3 space-y-2">
        <h2 className="font-semibold">{{ blocking: 'Blocking a car', window: 'Window or lights', emergency: 'Emergency / tow', custom: 'Message' }[a.kind]} ({a.car_id}), {new Date(a.created_at).toLocaleString('en-AE')}</h2>
        {[...a.messages].sort((x, y) => x.id - y.id).map(m => <p key={m.id} dir="auto">{m.sender === 'owner' ? 'You' : 'Scanner'}: {m.body}</p>)}
        {!a.seen_at && <button className="btn" onClick={() => run(seen(a.id))}>Mark seen</button>}
        {QUICK.map(q => <button key={q} className="alt text-sm" disabled={sending || a.messages.some(m => m.sender === 'owner' && m.body === q)} onClick={() => reply(a.id, q)}>{q}</button>)}
        <form onSubmit={e => { e.preventDefault(); if (lock.current) return; reply(a.id, e.target.m.value); e.target.reset() }}>
          <input name="m" className="field" required maxLength={300} placeholder="Reply, then press Enter" />
        </form>
      </article>)}
      <button className="alt" onClick={() => run(db.auth.signOut())}>Sign out</button>
      <button className="w-full p-3 text-red-300" onClick={async () => {
        if (note !== 'Tap delete again to erase your account.') return setNote('Tap delete again to erase your account.')
        const { error } = await db.rpc('delete_me')
        if (error) return setNote(error.message)
        await db.auth.signOut({ scope: 'local' }) }}>Delete my account and data</button>
    </main>)
}
