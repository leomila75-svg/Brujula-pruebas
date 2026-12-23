// Service worker: guarda la app en el teléfono y la abre desde ahí (sin pedir los archivos a Netlify en cada
// apertura). Cuando se publica una versión nueva, este archivo cambia: el teléfono la descarga una sola vez y
// la app se recarga sola. Los datos (/api y GitHub) siempre van a la red; la app guarda su última copia aparte.
const VERSION = 'brujula-v5.2.0-p16';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/api.js', './js/charts.js', './js/config.js', './js/data.js', './js/demo.js',
  './js/keys.js', './js/lectura.js', './js/model.js', './js/store.js', './js/util.js', './js/views.js', './js/vivo.js',
  './js/indices.js', './js/catalizador.js', './js/voz.js', './js/visita.js', './js/mapa-datos.js', './js/portafolio.js', './js/vista-portafolio.js', './js/regimen.js', './js/vista-mercados.js', './js/riskonoff.js', './js/mispv.js', './js/mispv-motor.js', './js/taylor.js', './js/mercado-ia.js', './js/utilidades.js', './js/mispv-extra.js', './js/largo-plazo.js', './js/pdf-extracto.js', './js/anim.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];
self.addEventListener('install', (e) => {
  // cache: 'reload' evita guardar copias viejas del caché HTTP del navegador.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== VERSION + '-fonts').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return; // datos: red directa
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(caches.open(VERSION + '-fonts').then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // Rutas internas de Netlify (por ejemplo su aviso «Powered by Netlify»): nunca se guardan en el teléfono.
  if (url.pathname.startsWith('/.netlify/')) return;
  // Caché primero: la app abre sin tocar Netlify. Si un archivo no está (primera vez), se pide y se guarda.
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('./index.html') : null);
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    } catch {
      return (await c.match('./index.html')) || Response.error();
    }
  }));
});
// Notificaciones de alertas de riesgo (las envía el proceso de GitHub cuando hay suscripción).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Brújula de Mercado', {
    body: d.body || '', icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: d.url || './#riesgo' }, tag: 'brujula-alerta', renotify: true
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ('focus' in c) { c.navigate && c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
