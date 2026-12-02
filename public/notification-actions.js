self.addEventListener('notificationclick', event => {
  if (event.notification.tag !== 'naka-digest') return
  event.notification.close()
  const reminders = new URL('/?reminders=1#reminders-title', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const windowClient of windows) {
      const opened = await windowClient.navigate(reminders)
      if (opened) {
        await opened.focus()
        return
      }
    }
    await self.clients.openWindow(reminders)
  })())
})

