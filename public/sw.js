// Only precache the public reader. Account pages, API responses and PDFs never enter this cache.
const cacheName = 'python-mama-reader-__VERSION__';
const reader = '/offline.html';
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const response = await fetch(reader, { cache: 'reload' });
      if (
        !response.ok ||
        !(await response.clone().text()).includes('data-offline-reader')
      )
        throw Error('Reader unavailable');
      await (await caches.open(cacheName)).put(reader, response);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('python-mama-reader-') && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const r = event.request;
  const url = new URL(r.url);
  if (
    r.mode !== 'navigate' ||
    r.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    (/\.[^/]+$/.test(url.pathname) && url.pathname !== reader)
  )
    return;
  event.respondWith(
    fetch(r).catch(
      async () =>
        (await caches.match(reader, { cacheName })) || Response.error(),
    ),
  );
});
