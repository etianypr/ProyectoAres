// Spec 049: ubicación certera (dueño, 2026-11-27). «X con Y» es una esquina: si las dos calles se
// cruzan, la parada es ese cruce (catálogo de OpenStreetMap, sin consultas); si no, ⚠ solo la
// calle. Lo demás de la 049 (sin «Aproximada», sin calle corta, calle repetida siempre, la
// etiqueta y el fuera de guía sin ⚠) está en las pruebas de cada módulo.
// Calles reales del catálogo; números de casa inventados (9xx, 24xx).
import { test } from "node:test";
import assert from "node:assert/strict";

// Los buscadores simulados ANTES de importar ubicarDireccion (MEMORY.md: si no, salen a la red).
let consultas = [];
let osm = () => [];
const fetchOriginal = globalThis.fetch;
globalThis.window = {};
globalThis.fetch = async (entrada) => {
  const url = typeof entrada === "string" ? entrada : entrada.url;
  consultas.push(url);
  if (url.includes("nominatim")) return new Response(JSON.stringify(osm(url)), { status: 200 });
  if (url === "/api/geocodificar") return new Response(JSON.stringify({ sugerencias: [] }), { status: 200 });
  return new Response("[]", { status: 200 });
};
test.after(() => {
  globalThis.fetch = fetchOriginal;
  delete globalThis.window;
});

const { ubicarDireccion } = await import("@/lib/geo/geocoding");
const { olvidarConsultasNominatim } = await import("@/lib/geo/geocoding/nominatim");
const { olvidarConsultasGoogle } = await import("@/lib/geo/geocoding/google");
const { dosCallesDe, esquinasDe } = await import("@/lib/geo/geocoding/esquinas");
const { lugarProvisorio, problemasDelPedido } = await import("@/lib/encomiendas/problemas");
const { distanciaMetros } = await import("@/lib/geo/coordenada");

test.beforeEach(() => {
  consultas = [];
  osm = () => [];
  olvidarConsultasNominatim();
  olvidarConsultasGoogle();
});

const tramoOsm = (nombre, lat, lng, id) => ({
  osm_type: "way",
  osm_id: id,
  lat: String(lat),
  lon: String(lng),
  category: "highway",
  name: nombre,
  address: { road: nombre, city: "Arica" },
});

/** El cruce de Avenida Linderos con Doctor Amador Neghme, según OpenStreetMap. */
const LINDEROS_NEGHME = { lat: -18.43881, lng: -70.28654 };

test("dosCallesDe: «X con Y», «X esq. Y», con o sin número; «entre X y Y» no es una esquina", () => {
  assert.deepEqual(dosCallesDe("LINDEROS CON NEGHME"), ["LINDEROS", "NEGHME"]);
  assert.deepEqual(dosCallesDe("TUCAPEL ESQ. DIEGO PORTALES"), ["TUCAPEL", "DIEGO PORTALES"]);
  assert.deepEqual(dosCallesDe("LINDEROS CON NEGHME 2480"), ["NEGHME", "LINDEROS"]);
  assert.deepEqual(dosCallesDe("NEGHME 2480 CON LINDEROS"), ["NEGHME", "LINDEROS"]);
  assert.equal(dosCallesDe("NEGHME 2480"), null);
  assert.equal(dosCallesDe("PASAJE 5 1765 ENTRE CALLE 2 Y CALLE 3"), null);
  assert.equal(dosCallesDe("NEGHME 2480 FRENTE A LA SEDE"), null);
});

test("esquinasDe: se cruzan o no, con el nombre oficial; «Pasaje 1» no es «Calle 1»", async () => {
  const [e, ...resto] = await esquinasDe("LINDEROS", "NEGHME");
  assert.equal(resto.length, 0);
  assert.deepEqual(e.calles, ["Avenida Linderos", "Doctor Amador Neghme"]);
  assert.ok(distanciaMetros(e, LINDEROS_NEGHME) < 5);
  assert.deepEqual(await esquinasDe("TUCAPEL", "DIEGO PORTALES"), [], "no se cruzan");
  const pasaje = await esquinasDe("PASAJE 1", "TOBALABA");
  assert.ok(pasaje.length > 0 && pasaje.every((x) => x.calles[0] === "Pasaje 1"));
});

test("«X con Y» sin número que se cruzan: Ubicada en la esquina, sin preguntarle a nadie", async () => {
  const r = await ubicarDireccion("LINDEROS CON NEGHME");
  assert.equal(r.tipo, "exacta");
  assert.equal(r.elegida.direccion, "Avenida Linderos con Doctor Amador Neghme");
  assert.ok(distanciaMetros(r.elegida, LINDEROS_NEGHME) < 5);
  assert.deepEqual(consultas, [], "ni Google ni OpenStreetMap");
  assert.deepEqual(lugarProvisorio(r), null, "no deja ⚠");
});

test("«X con Y» que no se cruzan: ⚠ solo la calle, buscando la primera", async () => {
  osm = (url) => (/tucapel/i.test(decodeURIComponent(url)) ? [tramoOsm("Tucapel", -18.48, -70.3, 1)] : []);
  const r = await ubicarDireccion("TUCAPEL CON DIEGO PORTALES");
  assert.equal(r.tipo, "solo_calle");
  assert.equal(r.elegida, null);
  assert.ok(consultas.some((u) => /tucapel/i.test(decodeURIComponent(u))), "se buscó la primera calle");
  const { problema } = lugarProvisorio(r);
  assert.deepEqual(problemasDelPedido({ lat: -18.48, lng: -70.3, problemas: [problema] }).map((x) => x.texto), ["Solo la calle"]);
});

test("«X con Y 2480» sin ese número en ninguna de las dos: también la esquina", async () => {
  const r = await ubicarDireccion("LINDEROS CON NEGHME 2480");
  assert.equal(r.tipo, "exacta");
  assert.ok(distanciaMetros(r.elegida, LINDEROS_NEGHME) < 5);
});

test("dos calles que se cruzan en dos lugares lejanos: elige el conductor (⚠ con cada esquina)", async () => {
  const r = await ubicarDireccion("1 NORTE CON CAMPO VERDE");
  assert.equal(r.tipo, "ambigua");
  assert.equal(r.elegida, null);
  assert.equal(r.candidatos.length, 2);
  assert.ok(r.candidatos.every((c) => c.detalle === "Esquina"));
  assert.ok(distanciaMetros(r.candidatos[0], r.candidatos[1]) > 300);
  assert.equal(lugarProvisorio(r).problema.tipo, "calle_repetida");
});
