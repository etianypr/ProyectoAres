// Política del service worker de la app del conductor (spec 015, R2): qué guarda
// y qué deja pasar. Lo que se protege: que nunca intercepte /api, Supabase ni
// los proveedores de afuera (ahí viajan datos), y que la app del conductor pueda
// abrir sin señal.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ORIGEN = "https://proyecto-ares-five.vercel.app";
const contexto = {
  self: { location: { origin: ORIGEN }, addEventListener() {} },
  URL,
};
vm.runInNewContext(readFileSync("public/sw.js", "utf8"), contexto);
const estrategia = (ruta, modo = "navigate", metodo = "GET") =>
  contexto.estrategiaPara(new URL(ruta, ORIGEN), modo, metodo);

test("la navegación del conductor va con red primero y copia de respaldo", () => {
  assert.equal(estrategia("/conductor"), "red-primero");
  assert.equal(estrategia("/conductor/encomiendas"), "red-primero");
  assert.equal(estrategia("/conductor/encomiendas?x=1"), "red-primero");
});

test("los estáticos de Next van de la caché", () => {
  assert.equal(estrategia("/_next/static/chunks/app.js", "no-cors"), "cache-primero");
});

test("nunca intercepta lo que lleva datos", () => {
  assert.equal(estrategia("/api/whatsapp/status", "cors"), "red");
  assert.equal(estrategia("/conductor/encomiendas", "navigate", "POST"), "red");
  assert.equal(estrategia("https://abc.supabase.co/rest/v1/encomienda_actividad", "cors"), "red");
  assert.equal(estrategia("https://api.openrouteservice.org/v2/directions/driving-car", "cors"), "red");
});

test("el panel del jefe y el login no se guardan", () => {
  assert.equal(estrategia("/encomiendas"), "red");
  assert.equal(estrategia("/login"), "red");
  assert.equal(estrategia("/conductorx"), "red");
});

test("lo que no se usa en 30 días vence; lo sin sello no (spec 033, G5)", () => {
  assert.equal(contexto.vencida(null, "2026-11-13"), false, "sin sello se sella hoy, no se borra");
  assert.equal(contexto.vencida("2026-11-13", "2026-11-13"), false);
  assert.equal(contexto.vencida("2026-10-14", "2026-11-13"), false, "30 días justos todavía no");
  assert.equal(contexto.vencida("2026-10-13", "2026-11-13"), true);
});

test("una redirección de Next que llega como 200 no sirve de copia (ensayo 2026-12-03)", () => {
  const redireccion = '<meta id="__next-page-redirect" http-equiv="refresh" content="1;url=/conductor/encomiendas"/>';
  assert.equal(contexto.esRedireccion(`<html><head>${redireccion}</head></html>`), true);
  assert.equal(contexto.esRedireccion("<html><head><title>Ruta del día</title></head></html>"), false);
});

/** Un service worker con caché y red falsas, para ver qué responde a una navegación. */
function swCon({ red, copias = {} }) {
  const caja = new Map(Object.entries(copias).map(([ruta, html]) => [ruta, html]));
  const ctx = {
    self: { location: { origin: ORIGEN }, addEventListener() {} },
    URL,
    Response,
    Headers,
    setTimeout,
    fetch: red,
    caches: {
      async open() {
        return {
          async match(p) {
            const ruta = new URL(typeof p === "string" ? p : p.url, ORIGEN).pathname;
            return caja.has(ruta) ? new Response(caja.get(ruta), { status: 200 }) : undefined;
          },
          async put(p, r) {
            caja.set(new URL(p.url ?? p, ORIGEN).pathname, await r.text());
          },
          async delete(p) {
            caja.delete(new URL(p.url ?? p, ORIGEN).pathname);
          },
        };
      },
    },
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), ctx);
  return { navegar: (ruta) => ctx.redPrimero({ url: new URL(ruta, ORIGEN).href, mode: "navigate" }), caja };
}
const sinRed = async () => {
  throw new TypeError("Failed to fetch");
};
const PANTALLA = "<html><title>Ruta del día</title></html>";
const REDIRECCION = '<html><meta id="__next-page-redirect" http-equiv="refresh" content="1;url=/conductor/encomiendas"/></html>';

test("sin red ni copia, una pantalla responde 503 y no un error de red (ensayo 2026-12-03)", async () => {
  const r = await swCon({ red: sinRed }).navegar("/conductor");
  assert.equal(r.status, 503, "con un 503 la APK muestra sin-senal.html; con un error de red, la página genérica");
});

test("sin red, la copia de una redirección se salta y abre la pantalla del día", async () => {
  const r = await swCon({ red: sinRed, copias: { "/conductor": REDIRECCION, "/conductor/encomiendas": PANTALLA } }).navegar("/conductor");
  assert.equal(await r.text(), PANTALLA);
});

test("un error del servidor no tapa la copia; sin copia, llega el error", async () => {
  const caido = async () => new Response("caído", { status: 502 });
  const conCopia = await swCon({ red: caido, copias: { "/conductor/encomiendas": PANTALLA } }).navegar("/conductor/encomiendas");
  assert.equal(await conCopia.text(), PANTALLA);
  const sinCopia = await swCon({ red: caido }).navegar("/conductor/encomiendas");
  assert.equal(sinCopia.status, 502);
});

test("con red, la redirección no se guarda y la pantalla sí", async () => {
  const { navegar, caja } = swCon({
    red: async (p) => {
      const html = new URL(p.url).pathname === "/conductor" ? REDIRECCION : PANTALLA;
      return Object.defineProperties(new Response(html, { status: 200 }), { type: { value: "basic" }, redirected: { value: false } });
    },
    copias: { "/conductor": REDIRECCION },
  });
  await navegar("/conductor");
  await navegar("/conductor/encomiendas");
  assert.equal(caja.has("/conductor"), false, "la redirección guardada de antes se borra");
  assert.equal(caja.get("/conductor/encomiendas"), PANTALLA);
});

test("el worker del mapa va con red primero (spec 047): sin red, la copia", () => {
  assert.equal(estrategia("/maplibre-gl-worker.mjs", "same-origin"), "red-primero");
});

test("al activarse no borra el mapa guardado (spec 047)", () => {
  const codigo = readFileSync("public/sw.js", "utf8");
  assert.match(codigo, /nombre !== CACHE && !nombre\.startsWith\(CACHE_MAPA\)/);
  assert.match(codigo, /CACHE_MAPA = "ares-mapa-"/);
});
