import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { db } from './lib'
import Scanner from './pages/Scanner'
import { Activate, SignIn } from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import './index.css'

function App() {
  const path = location.pathname.split('/')[1]
  const code = path && !['app', 'activate'].includes(path) ? path.toUpperCase() : null
  const [session, setSession] = useState(undefined)
  const [state, setState] = useState(undefined)
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = db.auth.onAuthStateChange((_, s) => setSession(s))
    if (code) db.rpc('car_state', { code }).then(({ data, error }) => setState(error ? 'error' : data))
    return () => data.subscription.unsubscribe()
  }, [])
  if (code) {
    if (state === undefined || session === undefined) return <p className="wrap">Loading…</p>
    if (state === 'active') return <Scanner code={code} />
    if (state === 'unassigned') return session ? <Activate code={code} /> : <SignIn />
    return <p className="wrap">{state === 'paused' ? 'The owner has paused this sticker. أوقف المالك هذا الملصق مؤقتاً.' : 'Sticker not available. Check your connection and scan again.'}</p>
  }
  if (path === 'activate') return <p className="wrap">Scan your sticker with your phone camera to activate it.</p>
  if (session === undefined) return null
  return session ? <Dashboard /> : <SignIn />
}
createRoot(document.getElementById('root')).render(<App />)
