import { createClient } from '@supabase/supabase-js'
export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
export async function enablePush() {
  if (!('PushManager' in window)) throw new Error('Install to Home Screen first, then enable alerts from the installed app.')
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked. Allow them in your phone settings.')
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const b64 = import.meta.env.VITE_VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')
  const key = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { error } = await db.from('push_subscriptions').upsert({ endpoint: sub.endpoint, subscription: sub.toJSON() })
  if (error) throw error
}
