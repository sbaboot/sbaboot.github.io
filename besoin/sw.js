importScripts('commun.js');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => e.waitUntil((async () => {
  let b = {};
  try { b = e.data.json(); } catch {}
  if (b.t === 'reponse') {
    await self.registration.showNotification(b.e === 'fait' ? "✅ C'est fait" : "👀 Il s'en occupe",
      { body: b.m, tag: 'r' + b.i, icon: 'icone.png', data: 'index.html' });
    return;
  }
  // D'abord garder le message, pour qu'il reste lisible même si l'affichage échoue.
  if (b.i) try {
    const tous = await lister();
    if (!tous.some(x => x.i === b.i)) { b.d = Date.now(); await garder(b); tous.push(b); }
    self.navigator.setAppBadge?.(tous.filter(x => x.etat !== 'fait').length).catch(() => {});
    (await self.clients.matchAll({ includeUncontrolled: true })).forEach(c => c.postMessage('recu'));
  } catch {}
  const qui = b.n ? `${b.n} a besoin…` : "J'ai besoin…";
  await self.registration.showNotification((b.q === 0 ? '🔴 ' : '') + qui, {
    body: [b.m || 'Ouvre pour lire.', precisions(b)].filter(Boolean).join('\n'),
    tag: b.i, icon: 'icone.png', data: 'recu.html',
  });
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL(e.notification.data || 'recu.html', self.registration.scope).href;
    const ouverte = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.split(/[?#]/)[0] === url);
    return ouverte ? ouverte.focus() : self.clients.openWindow(url);
  })());
});
