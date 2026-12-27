import { useEffect, useState } from 'react'
import { db } from '../lib'
import Bi from './Bi'

const T = {
  en: { dir: 'ltr', other: 'العربية', title: 'Contact the car owner', private: 'No phone numbers are shared.',
    blocking: 'Car is blocking mine', window: 'Window open or lights left on', emergency: 'Emergency / tow alert', custom: 'Send custom message',
    write: 'Type your message', send: 'Send', sent: 'Alert sent. Keep this page open for a reply.', seen: 'The owner has seen it.',
    fail: 'Could not send. Try again.', limit: 'This car already has several alerts. Wait a few minutes.', danger: 'Life at risk? Call 999.', you: 'You', owner: 'Owner', reply: 'Owner replied', slow: 'Please wait a minute before sending again.', again: 'You can send a new alert in', sec: 's' },
  ar: { dir: 'rtl', other: 'English', title: 'تواصل مع مالك المركبة', private: 'لا تتم مشاركة أرقام الهواتف.',
    blocking: 'سيارة محجوبة', window: 'نافذة مفتوحة أو الأنوار مضاءة', emergency: 'تنبيه طوارئ أو سحب المركبة', custom: 'إرسال رسالة مخصصة',
    write: 'اكتب رسالتك', send: 'إرسال', sent: 'تم إرسال التنبيه. أبقِ الصفحة مفتوحة لانتظار الرد.', seen: 'اطّلع المالك على التنبيه.',
    fail: 'تعذر الإرسال. حاول مرة أخرى.', limit: 'توجد عدة تنبيهات لهذه المركبة. انتظر بضع دقائق.', danger: 'هناك خطر على الحياة؟ اتصل على 999.', you: 'أنت', owner: 'المالك', reply: 'رد المالك', slow: 'يرجى الانتظار دقيقة قبل الإرسال مرة أخرى.', again: 'يمكنك إرسال تنبيه جديد بعد', sec: 'ث' },
}

export default function Scanner({ code }) {
  const [lang, setLang] = useState(navigator.language.startsWith('ar') ? 'ar' : 'en')
  const [token, setToken] = useState(() => sessionStorage.getItem('t:' + code))
  const [thread, setThread] = useState(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const t = T[lang]
  const left = () => Math.max(0, Math.ceil((Number(localStorage.getItem('cool:' + code) || 0) - Date.now()) / 1000))
  const [wait, setWait] = useState(left)
  useEffect(() => { const i = setInterval(() => setWait(left()), 1000); return () => clearInterval(i) }, [])
  const last = thread?.messages.filter(m => m.sender === 'owner').at(-1)
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = t.dir }, [lang])
  useEffect(() => {
    if (!token) return
    const load = () => db.rpc('thread', { tok: token }).then(({ data, error }) => {
      if (error) return
      if (data) setThread(data); else { sessionStorage.removeItem('t:' + code); setToken(null) }
    })
    load(); const i = setInterval(load, 4000); return () => clearInterval(i)
  }, [token, busy])

  async function send(body) {
    if (!body.token && left()) return setErr('slow')
    setBusy(true); setErr('')
    const { data, error } = await db.functions.invoke('alert', { body })
    if (error) {
      const d = await error.context?.json?.().catch(() => null)
      setErr(d?.error === 'rate_limit' ? 'limit' : d?.error === 'slow' ? 'slow' : 'fail')
    } else {
      if (!body.token) { localStorage.setItem('cool:' + code, Date.now() + 60000); setWait(60) }
      sessionStorage.setItem('t:' + code, data.token); setToken(data.token); setText('') }
    setBusy(false)
  }
  const box = (
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); send(token ? { token, message: text } : { code, kind: 'custom', message: text }) }}>
      <textarea className="field" required maxLength={300} placeholder={t.write} value={text} onChange={e => setText(e.target.value)} dir="auto" />
      <button className="btn" disabled={busy || !text.trim()}>{t.send}</button>
    </form>)

  return (
    <main className="wrap">
      <header className="flex items-center justify-between">
        <b className="text-gold text-xl">MySmartCar</b>
        <button className="text-cyan p-2" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>{t.other}</button>
      </header>
      <h1 className="text-2xl font-extrabold">{t.title}</h1>
      <p className="text-white/70">{t.private}</p>
      {err && <p role="alert" className="text-red-300">{t[err]}</p>}
      {token ? <>
        <div role="status" className={`rounded-2xl border p-4 ${last || thread?.seen ? 'border-green-400 bg-green-500/15 text-green-200' : 'border-cyan/40 text-cyan'}`}>
          <b className="block">{last ? '✅ ' + t.reply : thread?.seen ? '✅ ' + t.seen : t.sent}</b>
          {last && <div className="mt-2 text-lg text-white"><Bi text={last.body} /></div>}
        </div>
        {thread?.messages.map(m => <p key={m.id} dir="auto" className="rounded-xl bg-panel p-3"><b>{t[m.sender === 'owner' ? 'owner' : 'you']}: </b><Bi text={m.body} /></p>)}
        {box}
      </> : <>
        {wait > 0 && <p className="text-cyan">{t.again} {wait}{t.sec}</p>}
        {['blocking', 'window', 'emergency'].map(kind =>
          <button key={kind} className="alt" disabled={busy || wait > 0} onClick={() => send({ code, kind })}>{t[kind]}</button>)}
        <button className="alt" onClick={() => setOpen(!open)}>{t.custom}</button>
        {open && box}
      </>}
      <p className="text-sm text-white/60">{t.danger}</p>
    </main>)
}
