// Guarda o app e as bibliotecas no celular para abrir sem internet
const CACHE = 'bipar-v6';
const ARQUIVOS = [
  './', './index.html', './manifest.json', './ruas.js', './rotas.js', './icone-192.png', './icone-512.png',
  'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js',
  'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(ARQUIVOS.map(a => c.add(a)))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Página: tenta a internet primeiro (pega versão nova) e cai no guardado se estiver offline.
// Bibliotecas e dados do leitor de CEP: usa o guardado e só baixa na primeira vez.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.url.includes('viacep.com.br') || req.url.includes('tile.openstreetmap.org')) return;
  const pagina = !req.url.endsWith('/ruas.js') && (req.mode === 'navigate' || req.url.startsWith(self.registration.scope)); // ruas.js é grande: usa o guardado
  e.respondWith(pagina
    ? fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(req, c)); return r; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    : caches.match(req).then(r => r || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(CACHE).then(k => k.put(req, c)); }
        return res;
      }))
  );
});
