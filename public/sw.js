// Service worker de la app del conductor (spec 015, research R2).
//
// Guarda el "cascarón" de la app —el HTML de /conductor y los JS/CSS de Next—
// para que abra sin señal: los pedidos, la ruta y la cola ya viven en IndexedDB,
// lo único que faltaba era la página. Acá NO se guarda ningún dato de clientes: no
// toca /api, ni Supabase, ni nada de otro origen.
//
// Navegación del conductor: red primero (la versión publicada manda) con un tope
// de espera, porque en la periferia la red suele estar "conectada" sin llegar a
// ningún lado; si no responde, la copia guardada. Estáticos de Next: caché
// primero (llevan hash en el nombre, no cambian).
const CACHE = "ares-conductor-v1";
// El mapa guardado para verse sin conexión (spec 047, lib/geo/mapa-guardado): lo
// maneja la página, no este service worker, y no se borra al activarse uno nuevo.
const CACHE_MAPA = "ares-mapa-";
// El worker de MapLibre se sirve desde public/ (no lleva hash): sin él el mapa no
// arranca, así que sin red se usa la copia (spec 047).
const WORKER_MAPA = "/maplibre-gl-worker.mjs";
// Adonde lleva /conductor. Sin red no se puede seguir esa redirección, así que
// cualquier pantalla del conductor cae a esta copia.
const INICIO = "/conductor/encomiendas";
// Una redirección de Next con la página ya en camino (loading.tsx) no llega como 307:
// llega como 200 con esta marca y la página se redirige sola. La copia de /conductor
// era eso (ensayo en el V2430, 2026-12-03): sin red abría una página que solo pedía
// otra, y una redirección a /login guardada dejaría la app sin abrir. No se guarda,
// y sin red se salta hacia la pantalla del día.
const MARCA_REDIRECCION = "__next-page-redirect";
const MS_ESPERA_RED = 4000;
// Lo guardado no puede crecer para siempre (spec 033, G5): cada deploy trae JS
// nuevo (con otro hash) y el viejo quedaba en el teléfono. Cada copia lleva el
// día de su último uso, y lo que no se usó en DIAS_SIN_USO se borra. Lo que se
// usa (la red de calles, el mapa, la pantalla) se vuelve a sellar al usarlo, y
// la página de inicio no se borra nunca: sin ella no abre sin señal.
const DIAS_SIN_USO = 30;
const SELLO = "x-ares-usado";
let limpiadoEl = null;
// El día de la última limpieza, guardado en la misma caché: el service worker se
// apaga y prende muchas veces al día.
const MARCA = "/__ares-limpieza";

/** "YYYY-MM-DD" de hoy (UTC: solo cuenta días de diferencia). */
function hoy() {
  return new Date().toISOString().slice(0, 10);
}

/** ¿Una copia sellada el día `sello` ya lleva DIAS_SIN_USO sin usarse? Sin
 *  sello (guardada antes de esto) no es vieja: se sella hoy. Pura. */
function vencida(sello, dia) {
  if (!sello) return false;
  return Date.parse(dia) - Date.parse(sello) > DIAS_SIN_USO * 86_400_000;
}

/** ¿Es el HTML de una redirección de Next (200 que se redirige sola)? Pura. */
function esRedireccion(html) {
  return html.includes(MARCA_REDIRECCION);
}

/** "red" = no se intercepta · "red-primero" · "cache-primero". */
function estrategiaPara(url, modo, metodo) {
  if (metodo !== "GET") return "red";
  if (url.origin !== self.location.origin) return "red";
  if (url.pathname.startsWith("/api/")) return "red";
  if (url.pathname.startsWith("/_next/static/")) return "cache-primero";
  if (url.pathname === WORKER_MAPA) return "red-primero";
  const delConductor = url.pathname === "/conductor" || url.pathname.startsWith("/conductor/");
  if (modo === "navigate" && delConductor) return "red-primero";
  return "red";
}

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    (async () => {
      for (const nombre of await caches.keys()) {
        if (nombre !== CACHE && !nombre.startsWith(CACHE_MAPA)) await caches.delete(nombre);
      }
      await self.clients.claim();
      await limpiar();
    })(),
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  const estrategia = estrategiaPara(new URL(pedido.url), pedido.mode, pedido.method);
  if (estrategia !== "red" && limpiadoEl !== hoy()) evento.waitUntil(limpiar());
  if (estrategia === "cache-primero") evento.respondWith(cachePrimero(pedido));
  else if (estrategia === "red-primero") evento.respondWith(redPrimero(pedido));
});

async function cachePrimero(pedido) {
  const cache = await caches.open(CACHE);
  const guardada = await cache.match(pedido);
  if (guardada) {
    // Una vez por día: lo que se usa no vence.
    if (guardada.headers.get(SELLO) !== hoy()) sellar(cache, pedido, guardada.clone()).catch(() => {});
    return guardada;
  }
  const respuesta = await fetch(pedido);
  if (respuesta.ok) await sellar(cache, pedido, respuesta.clone());
  return respuesta;
}

/** Guarda la copia con el día de hoy en una cabecera propia. */
async function sellar(cache, pedido, respuesta) {
  const cabeceras = new Headers(respuesta.headers);
  cabeceras.set(SELLO, hoy());
  const cuerpo = await respuesta.blob();
  await cache.put(pedido, new Response(cuerpo, { status: respuesta.status, statusText: respuesta.statusText, headers: cabeceras }));
}

/** Borra lo que no se usó en DIAS_SIN_USO (nunca la página de inicio) y sella lo
 *  que se guardó antes de que hubiera sellos. A lo más una vez por día. */
async function limpiar() {
  const dia = hoy();
  if (limpiadoEl === dia) return;
  limpiadoEl = dia;
  try {
    const cache = await caches.open(CACHE);
    const marca = await cache.match(MARCA);
    if (marca && (await marca.text()) === dia) return;
    for (const pedido of await cache.keys()) {
      const ruta = new URL(pedido.url).pathname;
      if (ruta === INICIO || ruta === MARCA) continue;
      const guardada = await cache.match(pedido);
      if (!guardada) continue;
      const sello = guardada.headers.get(SELLO);
      if (vencida(sello, dia)) await cache.delete(pedido);
      else if (!sello) await sellar(cache, pedido, guardada);
    }
    await cache.put(MARCA, new Response(dia));
  } catch {
    // Sin poder limpiar no pasa nada: se intenta mañana.
    limpiadoEl = null;
  }
}

async function redPrimero(pedido) {
  const cache = await caches.open(CACHE);
  const red = fetch(pedido).then(async (respuesta) => {
    // Solo páginas buenas y finales: una redirección (a /login, a /conductor/…)
    // no es una pantalla que se pueda mostrar sin red.
    if (respuesta.ok && respuesta.type === "basic" && !respuesta.redirected) {
      const copia = respuesta.clone();
      if (pedido.mode !== "navigate" || !esRedireccion(await copia.clone().text())) await sellar(cache, pedido, copia);
      // La redirección guardada antes de esto ya no sirve de copia.
      else await cache.delete(pedido, { ignoreSearch: true });
    }
    return respuesta;
  });
  const tope = new Promise((resolver) => setTimeout(() => resolver(null), MS_ESPERA_RED));

  const navegacion = pedido.mode === "navigate";
  try {
    const primera = await Promise.race([red, tope]);
    // Un error del servidor (Vercel o Supabase caídos) no tapa la copia de la pantalla.
    if (primera && !(navegacion && primera.status >= 500)) return primera;
  } catch {
    // Sin red: se sigue con la copia.
  }
  // La página de inicio reemplaza solo a otra página, nunca a un archivo (el worker del mapa).
  let guardada = await cache.match(pedido, { ignoreSearch: true });
  if (guardada && navegacion && esRedireccion(await guardada.clone().text())) guardada = undefined;
  if (!guardada && navegacion) guardada = await cache.match(INICIO);
  if (guardada) return guardada;
  // Sin copia: se espera a la red aunque tarde. Una pantalla que no llega no termina en
  // error de red: con este service worker andando, la WebView mostraba su página genérica
  // sin botones y la APK no mostraba la suya (ensayo 2026-12-03). Va la misma de la APK
  // (capacitor/www/sin-senal.html), servida desde aquí.
  return navegacion ? red.catch(() => sinConexion()) : red;
}

/** La pantalla «Sin conexión» de una pantalla que no llegó ni tiene copia: la misma de
 *  la APK. «Reintentar» y la vuelta de la conexión la vuelven a pedir. */
function sinConexion() {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>ARES — Sin conexión</title>
<style>:root{--marca:#c2410c;--fondo:#fafaf9;--texto:#1c1917;--apagado:#57534e}@media (prefers-color-scheme:dark){:root{--fondo:#1c1917;--texto:#fafaf9;--apagado:#a8a29e}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--fondo);color:var(--texto);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
main{max-width:22rem}.icono{width:56px;height:56px;margin:0 auto 16px;border-radius:16px;background:var(--marca);color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700}
h1{font-size:1.25rem;margin:0 0 8px}p{margin:0 0 24px;color:var(--apagado);line-height:1.45}button{width:100%;height:48px;border:0;border-radius:999px;background:var(--marca);color:#fff;font-size:1rem;font-weight:600}</style></head>
<body><main><div class="icono" aria-hidden="true">A</div><h1>Sin conexión</h1><p>No se pudo abrir ARES. La primera vez del día hay que abrirla con conexión; después funciona aunque se corte.</p>
<button type="button" onclick="location.reload()">Reintentar</button></main><script>addEventListener("online",function(){location.reload()})</script></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
