self.addEventListener('push', e => {
  const d = e.data?.json() ?? {}
  e.waitUntil(self.registration.showNotification(d.title || 'MySmartCar', {
    body: d.body, icon: '/icon-192.png', tag: d.tag, renotify: !!d.tag, requireInteraction: true }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(clients.matchAll({ type: 'window' }).then(w => w[0] ? w[0].focus() : clients.openWindow('/app')))
})
