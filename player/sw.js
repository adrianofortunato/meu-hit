// Guarda o app no celular. Busca sempre a versão nova e usa a guardada se a rede falhar.
const NOME = 'meu-hit';
const ARQUIVOS = ['./', 'jsQR.js', 'deezer.js', 'cartas.json', 'manifest.webmanifest', 'icone-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NOME).then(c => c.addAll(ARQUIVOS))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || new URL(e.request.url).search) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(NOME).then(c => c.put(e.request, copia))); }
    // Site fora do ar por um instante: abre a versão guardada
    return r.ok ? r : caches.match(e.request, { ignoreSearch: true }).then(g => g || r);
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
