import { useEffect, useState } from 'react'
import { db } from '../lib'

export function SignIn() {
  const [email, setEmail] = useState(''), [otp, setOtp] = useState(''), [sent, setSent] = useState(false), [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault(); setErr('')
    const { error } = sent ? await db.auth.verifyOtp({ email, token: otp, type: 'email' }) : await db.auth.signInWithOtp({ email })
    if (error) setErr(error.message); else setSent(true)
  }
  return (
    <form className="wrap" onSubmit={submit}>
      <h1 className="text-2xl font-extrabold text-gold">MySmartCar owner sign in</h1>
      <input className="field" type="email" required placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
      {sent && <input className="field" inputMode="numeric" required placeholder="Code from your email" value={otp} onChange={e => setOtp(e.target.value)} />}
      <p className="text-red-300">{err}</p>
      <button className="btn">{sent ? 'Verify code' : 'Email me a code'}</button>
    </form>)
}

const MSG = { bad_pin: 'Wrong activation PIN. Check the card that came with your sticker.', unavailable: 'This sticker cannot be activated. Contact support.', denied: 'Please accept the privacy policy.' }

export function Activate({ code }) {
  const [f, setF] = useState({ name: '', phone: '', plate: '', pin: '' }), [consent, setConsent] = useState(false), [err, setErr] = useState('')
  useEffect(() => {
    db.from('owners').select('name, phone').maybeSingle().then(({ data }) => { if (data) setF(v => ({ ...v, ...data })) })
  }, [])
  async function submit(e) {
    e.preventDefault()
    const { data, error } = await db.rpc('activate', { code, ...f, consent })
    if (data === 'ok') location.assign('/app'); else setErr(error?.message || MSG[data])
  }
  return (
    <form className="wrap" onSubmit={submit}>
      <h1 className="text-2xl font-extrabold text-gold">Activate {code}</h1>
      {[['name', 'Your name'], ['phone', 'WhatsApp number (+971…)'], ['plate', 'Plate number (optional)'], ['pin', '6-digit activation PIN']].map(([k, label]) =>
        <input key={k} className="field" placeholder={label} aria-label={label} required={k !== 'plate'} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />)}
      <label className="flex gap-2 text-sm"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} />
        I agree that MySmartCar stores these details to deliver alerts about my car, and may send my number to a WhatsApp provider for reminders. I can delete them at any time.</label>
      <p className="text-red-300">{err}</p>
      <button className="btn">Activate sticker</button>
    </form>)
}
