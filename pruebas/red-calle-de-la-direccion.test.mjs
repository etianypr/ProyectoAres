// La parada en la calle que dice su dirección (terreno 2026-12-03: «el punto y el final
// de la ruta quedaron lejos de donde realmente era»).
//
// Lo que se prueba: qué calles nombra una dirección; que una casa más cerca de otra
// calle se entrega en la de su dirección si pasa a 60 m o menos, y que entonces
// «Navegar» va a esa calle; que sin calle cerca, sin dirección o con un Plus Code queda
// la más cercana, como antes; que en un condominio la entrada usa la calle de la
// dirección si se juntan varias; y que la red de Arica trae los nombres y los usa.
//
// La grilla de 3 × 3 cruces de pruebas/red-de-juguete.mjs (cuadras de ~100 m):
//
//     0 ——— 1 ——— 2
//     |     ‖     |      ‖ Las Acacias (la columna del medio)
//     3 ═══ 4 ═══ 5      ═ Los Aromos (la fila del medio)
//     |     ‖     |
//     6 ——— 7 ——— 8
//
// Direcciones inventadas sobre calles reales de Arica.
import test from "node:test";
import assert from "node:assert/strict";
import { entregaEn, olvidarEntregas } from "@/lib/geo/red/entrada";
import { callesDeLaDireccion, nombresDeLasCalles } from "@/lib/geo/red/nombres";
import { cargarRed } from "@/lib/geo/red/grafo";
import { pegarALaRed, dondeSePara } from "@/lib/geo/red/pegar";
import { esInterna } from "@/lib/geo/red/entrada";
import { destinoParaNavegar } from "@/lib/geo/ruta-por-calles";
import { esDireccionDeCondominio } from "@/lib/geo/geocoding/consulta";
import { en, grilla, PRIVADA, SIN_PARADA } from "./red-de-juguete.mjs";

const NOMBRES = { "3-4": "Los Aromos", "4-5": "Los Aromos", "1-4": "Las Acacias", "4-7": "Las Acacias" };
const conNombres = () => grilla(3, 3, { nombres: NOMBRES });
const nombreDe = (red, k) => red.nombres[red.nombreDe[k]] ?? null;
const cerca = (a, b, metros = 1) => Math.hypot((a.lat - b.lat) * 111_195, (a.lng - b.lng) * 105_400) <= metros;

test("las calles que nombra una dirección: la de la casa y las que cruza, sin unidades ni ciudad", () => {
  assert.deepEqual(callesDeLaDireccion("Los Aromos 1450 depto 21"), ["Los Aromos"]);
  assert.deepEqual(callesDeLaDireccion("Pasaje 1 1450, Arica"), ["Pasaje 1"]);
  assert.deepEqual(callesDeLaDireccion("LINDEROS CON NEGHME 2480"), ["NEGHME", "LINDEROS"]);
  assert.deepEqual(callesDeLaDireccion("Chacabuco 500 frente a la sede"), ["Chacabuco"]);
  assert.deepEqual(callesDeLaDireccion("GMCP+MX ARICA"), []);
  assert.deepEqual(callesDeLaDireccion("Pasaje"), []);
  assert.deepEqual(callesDeLaDireccion(""), []);
  assert.deepEqual(callesDeLaDireccion(null), []);
});

test("una casa más cerca de la calle que dobla se entrega en la de su dirección, y «Navegar» va ahí", () => {
  const { red, arista } = conNombres();
  // A 33 m de Los Aromos y a 11 m de Las Acacias.
  const casa = en(1.3, 1.1);
  assert.equal(nombreDe(red, pegarALaRed(red, casa).arista), "Las Acacias", "la más cercana es la otra");
  const e = entregaEn(red, { ...casa, direccion: "Los Aromos 1450" });
  assert.equal(e.arista, arista(4, 5));
  assert.equal(e.entrada, null);
  assert.ok(e.destino && cerca(e.destino, en(1, 1.1), 2), `Google Maps va a Los Aromos, no a ${JSON.stringify(e.destino)}`);
  // La misma casa escrita con la otra calle se queda en la otra.
  assert.equal(nombreDe(red, entregaEn(red, { ...casa, direccion: "Las Acacias 880" }).arista), "Las Acacias");
  // Una letra mal leída en la guía se acepta, como al ubicar la dirección.
  assert.equal(entregaEn(red, { ...casa, direccion: "Los Aromo 1450" }).arista, arista(4, 5));
});

test("si la calle de la dirección ya es la más cercana, nada cambia y «Navegar» va al punto de la casa", () => {
  const { red } = conNombres();
  const casa = en(1.1, 1.3); // a 11 m de Los Aromos
  const e = entregaEn(red, { ...casa, direccion: "Los Aromos 1450" });
  assert.equal(e.arista, pegarALaRed(red, casa).arista);
  assert.equal(e.destino, null);
});

test("sin la calle de la dirección a 60 m, sin dirección o con un Plus Code: la más cercana, como antes", () => {
  const { red } = conNombres();
  // A 78 m de Los Aromos y a 11 m de Las Acacias.
  const lejos = en(1.7, 1.1);
  const masCercana = pegarALaRed(red, lejos).arista;
  assert.equal(entregaEn(red, { ...lejos, direccion: "Los Aromos 1450" }).arista, masCercana);
  assert.equal(entregaEn(red, { ...lejos, direccion: "Los Aromos 1450" }).destino, null);
  const casa = en(1.3, 1.1);
  for (const direccion of [undefined, null, "", "GMCP+MX ARICA", "Pedro Montt 300"]) {
    assert.equal(entregaEn(red, { ...casa, direccion }).arista, pegarALaRed(red, casa).arista, String(direccion));
  }
});

test("con dos calles en la dirección vale la más cercana de las dos", () => {
  const { red } = conNombres();
  const casa = en(1.3, 1.1);
  assert.equal(nombreDe(red, entregaEn(red, { ...casa, direccion: "Las Acacias con Los Aromos 1450" }).arista), "Las Acacias");
  assert.equal(nombreDe(red, entregaEn(red, { ...casa, direccion: "Los Aromos con Las Acacias 1450" }).arista), "Las Acacias");
});

test("Navegar usa la calle de la dirección (con la red de Arica cargada se prueba aparte); sin red, el punto", () => {
  // destinoParaNavegar mira la red en memoria; sin ella devuelve el punto, sin la dirección.
  const casa = en(1.3, 1.1);
  assert.deepEqual(Object.keys(destinoParaNavegar({ ...casa, direccion: "Los Aromos 1450" })).sort(), ["lat", "lng"]);
});

test("en un condominio, si en la entrada se juntan varias calles, va en la de la dirección", () => {
  const PASAJE_PRIVADO = 7 | SIN_PARADA | PRIVADA;
  // El pasaje privado sale al cruce 5, donde llegan Chacabuco (2—5—8) y Los Aromos (4—5).
  const { red, arista } = grilla(3, 3, {
    nombres: { "4-5": "Los Aromos", "2-5": "Chacabuco", "5-8": "Chacabuco" },
    extra: { nodos: [en(1, 2.6), en(2, 2.6)], aristas: [[5, 9, PASAJE_PRIVADO], [9, 10, PASAJE_PRIVADO]] },
  });
  const casa = en(1.4, 2.62); // a 2 m del pasaje
  for (const direccion of ["Los Aromos 1450 casa 7", "Chacabuco 880 depto 3"]) {
    assert.equal(esDireccionDeCondominio(direccion), true);
    const e = entregaEn(red, { ...casa, direccion });
    assert.ok(e.entrada && cerca(e.entrada, en(1, 2)), `la entrada es el cruce 5, no ${JSON.stringify(e.entrada)}`);
    assert.deepEqual(e.destino, e.entrada);
    const esperada = direccion.startsWith("Los Aromos") ? [arista(4, 5)] : [arista(2, 5), arista(5, 8)];
    assert.ok(esperada.includes(e.arista), `${direccion}: arista ${e.arista}`);
  }
});

test("olvidarEntregas olvida lo calculado con las direcciones del día", () => {
  const { red, arista } = conNombres();
  const parada = { ...en(1.3, 1.1), direccion: "Los Aromos 1450" };
  assert.equal(entregaEn(red, parada).arista, arista(4, 5));
  olvidarEntregas();
  assert.equal(entregaEn(red, parada).arista, arista(4, 5));
});

test("la red de Arica trae los nombres y cada parada queda en la calle de su dirección", async () => {
  const red = await cargarRed();
  assert.ok(red, "no se cargó la red de Arica");
  assert.ok(red.nombres.length > 1000, `${red.nombres.length} nombres`);
  const conNombre = red.nombreDe.filter((f) => f >= 0).length;
  assert.ok(conNombre / red.nAristas > 0.6, `${conNombre} de ${red.nAristas} tramos con nombre`);
  // Los números separan calles: 18 de Septiembre no es 19 de Septiembre.
  const filas = nombresDeLasCalles(red, ["18 de Septiembre"]);
  assert.ok(filas.size > 0);
  for (const f of filas) assert.match(red.nombres[f], /18/);

  // Una casa a 25 m de cada tramo con nombre (de a uno cada 40, en su mitad, a los dos
  // lados): con su dirección queda en una calle con ese nombre.
  const M = 111_195;
  let revisadas = 0;
  let enOtraAntes = 0;
  for (let k = 0; k < red.nAristas; k += 40) {
    const nombre = red.nombres[red.nombreDe[k]];
    if (!nombre || esInterna(red, k) || !dondeSePara(red, k) || red.largo[k] < 40) continue;
    const principal = nombre.split(";")[0];
    if (esDireccionDeCondominio(`${principal} 100`) || callesDeLaDireccion(`${principal} 100`).length === 0) continue;
    const a = { lat: red.lat[red.desde[k]], lng: red.lng[red.desde[k]] };
    const b = { lat: red.lat[red.hasta[k]], lng: red.lng[red.hasta[k]] };
    const cos = Math.cos((a.lat * Math.PI) / 180);
    const dx = (b.lng - a.lng) * M * cos;
    const dy = (b.lat - a.lat) * M;
    const largo = Math.hypot(dx, dy);
    if (largo < 30) continue;
    for (const lado of [-1, 1]) {
      const casa = {
        lat: (a.lat + b.lat) / 2 + (lado * 25 * dx) / largo / M,
        lng: (a.lng + b.lng) / 2 - (lado * 25 * dy) / largo / (M * cos),
      };
      const antes = pegarALaRed(red, casa);
      const e = entregaEn(red, { ...casa, direccion: `${principal} 100` });
      if (!antes || !e) continue;
      revisadas++;
      if (!nombresDeLasCalles(red, [principal]).has(red.nombreDe[antes.arista])) enOtraAntes++;
      assert.ok(nombresDeLasCalles(red, [principal]).has(red.nombreDe[e.arista]), `${principal}: quedó en ${red.nombres[red.nombreDe[e.arista]] ?? "una calle sin nombre"}`);
    }
  }
  console.log(`  red de Arica: ${revisadas} casas a 25 m de su calle; antes ${enOtraAntes} quedaban en otra calle, ahora 0`);
  assert.ok(revisadas > 200, `${revisadas} casas revisadas`);
});
