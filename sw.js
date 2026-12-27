const CACHE_NAME = 'umc-shift-a-offline-v5';
const APP_SHELL = [
  new URL('./', self.registration.scope).href,
  new URL('./index.html', self.registration.scope).href,
  new URL('./manifest.json', self.registration.scope).href,
  new URL('./icons/launchericon-192x192.png', self.registration.scope).href,
  new URL('./icons/launchericon-512x512.png', self.registration.scope).href
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache each file independently so one missing/redirected optional asset
    // cannot prevent the entire app from being available offline.
    await Promise.all(APP_SHELL.map(async url => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(url, response);
        }
      } catch (error) {
        // Keep installing; the app shell may still be cached successfully.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // GitHub Pages hosts many repositories on one origin. Only remove
    // previous caches belonging to this app; never touch other GitHub apps.
    await Promise.all(keys
      .filter(key => key.startsWith('umc-shift-a-offline-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const appBase = new URL(self.registration.scope);
  const isInsideThisApp = url.href.startsWith(appBase.href);
  if (!isInsideThisApp) return;

  const isNavigation = request.mode === 'navigate' ||
    url.pathname.endsWith('/index.html') ||
    (url.pathname.endsWith('/') && url.href.startsWith(appBase.href));

  if (isNavigation) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request)) ||
          (await cache.match(new URL('./index.html', appBase).href)) ||
          (await cache.match(appBase.href)) ||
          new Response('অফলাইন কপি পাওয়া যায়নি। একবার ইন্টারনেট চালু রেখে অ্যাপটি খুলুন।', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
