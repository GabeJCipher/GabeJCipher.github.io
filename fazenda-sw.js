// Fazenda em Dia: abre o app mesmo sem internet. Só cuida do fazenda.html, não do resto do site.
const CACHE = 'fazenda-em-dia-app-1';
const PAGE = new URL('fazenda.html', self.location).href;
const FONTS = 'https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Figtree:wght@500;700;800&display=swap';
const LIBS = ['https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js'];
const HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const get = u => fetch(u, { mode: 'cors', credentials: 'omit' }).then(r => { if (!r.ok) throw Error(u); return r; });

async function fill() {
  const c = await caches.open(CACHE), put = async u => { if (!(await c.match(u))) await c.put(u, await get(u)); };
  const fonts = async () => {
    await put(FONTS);
    const css = await (await c.match(FONTS)).text();
    await Promise.allSettled([...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]))].map(put));
  };
  await Promise.allSettled([...LIBS.map(put), fonts()]);
}
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(PAGE, { cache: 'reload' }))).then(fill));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('fazenda-em-dia-app-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// Página: tenta a versão nova; sem sinal (ou sinal muito ruim), abre a guardada.
async function page(e) {
  const c = await caches.open(CACHE), old = await c.match(PAGE);
  const net = fetch(PAGE, { cache: 'no-cache' }).then(async r => { if (r.ok) await c.put(PAGE, r.clone()); return r; });
  if (!old) return net;
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise(ok => setTimeout(ok, 4000, old.clone()));
  return Promise.race([net.then(r => r.status >= 500 ? old : r, () => old), slow]);
}
async function kept(req) {
  const c = await caches.open(CACHE), old = await c.match(req.url);
  if (old) return old;
  const r = await fetch(req);
  if (r.ok) await c.put(req.url, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate' && u.origin + u.pathname === PAGE) e.respondWith(page(e));
  else if (HOSTS.includes(u.hostname)) e.respondWith(kept(e.request));
});
