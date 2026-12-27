import { useEffect, useState } from 'react'
import { db } from '../lib'
import Bi from './Bi'
import { AlertTriangle, Car, ChevronRight, Globe, Lightbulb, Lock, MessageSquare, Phone, Siren } from 'lucide-react'

const CARDS = {
  blocking: [Car, 'text-amber-300 bg-amber-400/15', 'hover:border-amber-400/60'],
  window: [Lightbulb, 'text-sky-300 bg-sky-400/15', 'hover:border-sky-400/60'],
  emergency: [Siren, 'text-red-300 bg-red-500/15', 'hover:border-red-400/60'],
  custom: [MessageSquare, 'text-gold bg-gold/15', 'hover:border-gold/60'],
}

const T = {
  en: { dir: 'ltr', other: 'العربية', title: 'Contact the car owner', private: 'No phone numbers are shared.',
    blocking: 'Car is blocking mine', window: 'Window open or lights left on', emergency: 'Emergency / tow alert', custom: 'Send custom message',
    write: 'Type your message', send: 'Send', sent: 'Alert sent. Keep this page open for a reply.', seen: 'The owner has seen it.',
    fail: 'Could not send. Try again.', limit: 'This car already has several alerts. Wait a few minutes.', danger: 'Life at risk? Call 999.', pill: 'Private • No number shared', sticker: 'Sticker', sub: { blocking: 'Ask the owner to move the car', window: 'Something was left open or on', emergency: 'Towing or building security', custom: 'Write your own note' }, you: 'You', owner: 'Owner', reply: 'Owner replied', slow: 'Please wait a minute before sending again.', again: 'You can send a new alert in', sec: 's' },
  ar: { dir: 'rtl', other: 'English', title: 'تواصل مع مالك المركبة', private: 'لا تتم مشاركة أرقام الهواتف.',
    blocking: 'سيارة محجوبة', window: 'نافذة مفتوحة أو الأنوار مضاءة', emergency: 'تنبيه طوارئ أو سحب المركبة', custom: 'إرسال رسالة مخصصة',
    write: 'اكتب رسالتك', send: 'إرسال', sent: 'تم إرسال التنبيه. أبقِ الصفحة مفتوحة لانتظار الرد.', seen: 'اطّلع المالك على التنبيه.',
    fail: 'تعذر الإرسال. حاول مرة أخرى.', limit: 'توجد عدة تنبيهات لهذه المركبة. انتظر بضع دقائق.', danger: 'هناك خطر على الحياة؟ اتصل على 999.', pill: 'خصوصية تامة • لا تتم مشاركة الرقم', sticker: 'ملصق', sub: { blocking: 'اطلب من المالك تحريك المركبة', window: 'شيء ما تُرك مفتوحاً أو مضاءً', emergency: 'سحب المركبة أو أمن المبنى', custom: 'اكتب ملاحظتك' }, you: 'أنت', owner: 'المالك', reply: 'رد المالك', slow: 'يرجى الانتظار دقيقة قبل الإرسال مرة أخرى.', again: 'يمكنك إرسال تنبيه جديد بعد', sec: 'ث' },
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

  const option = (kind, onClick, disabled) => {
    const [Icon, tint, edge] = CARDS[kind]
    return (
      <button key={kind} className={`alt ${edge} flex items-center gap-4`} disabled={disabled} onClick={onClick}>
        <span className={`rounded-xl p-3 ${tint}`}><Icon size={24} /></span>
        <span className="flex-1"><b className="block font-semibold">{t[kind]}</b><span className="text-xs text-white/55">{t.sub[kind]}</span></span>
        <ChevronRight size={18} className="text-white/30 rtl:rotate-180" />
      </button>)
  }

  return (
    <main className="wrap pb-10">
      <div className="flex justify-end">
        <button className="glass flex items-center gap-2 px-3 py-2 text-sm" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}><Globe size={16} />{t.other}</button>
      </div>
      <header className="flex flex-col items-center gap-3 pb-3 text-center">
        <img src="/icon-192.png" alt="" className="h-20 w-20 rounded-3xl border border-gold/40 shadow-lg shadow-gold/20" />
        <p className="text-lg font-extrabold tracking-widest text-gold" dir="ltr">MY SMART CAR</p>
        <h1 className="text-2xl font-extrabold">{t.title}</h1>
        <span className="flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-3 py-1 text-xs text-gold"><Lock size={12} />{t.pill}</span>
        <span className="text-xs text-white/50">{t.sticker} <b dir="ltr" className="text-white/80">{code}</b></span>
      </header>
      {err && <p role="alert" className="glass flex items-center gap-2 !border-red-400/40 p-3 text-sm text-red-200"><AlertTriangle size={16} />{t[err]}</p>}
      {token ? <>
        <div role="status" className={`rounded-2xl border p-4 backdrop-blur-md ${last || thread?.seen ? 'border-green-400/60 bg-green-500/15 text-green-200' : 'border-cyan/30 bg-cyan/5 text-cyan'}`}>
          <b className="block">{last ? '✅ ' + t.reply : thread?.seen ? '✅ ' + t.seen : t.sent}</b>
          {last && <div className="mt-2 text-lg text-white"><Bi text={last.body} /></div>}
        </div>
        {thread?.messages.map(m => <div key={m.id} dir="auto" className="glass p-3 text-sm"><b className="text-gold">{t[m.sender === 'owner' ? 'owner' : 'you']}</b><Bi text={m.body} /></div>)}
        {box}
      </> : <>
        {wait > 0 && <p className="text-center text-sm text-cyan">{t.again} {wait}{t.sec}</p>}
        {['blocking', 'window', 'emergency'].map(kind => option(kind, () => send({ code, kind }), busy || wait > 0))}
        {option('custom', () => setOpen(!open), false)}
        {open && box}
      </>}
      <a href="tel:999" className="flex items-center justify-center gap-2 rounded-2xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200 transition hover:bg-red-500/20"><Phone size={16} />{t.danger}</a>
    </main>)
}
