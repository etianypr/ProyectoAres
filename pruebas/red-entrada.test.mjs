// Spec 031: en un condominio, la parada se entrega en su entrada (dueño, 2026-11-12).
// Desde el 2026-12-03 (dueño), la dirección del pedido también dice si la casa está en
// un condominio, y la entrada es la salida más cercana por dentro que tiene portón en
// el mapa o, si ninguna lo tiene, la salida más cercana (src/lib/geo/red/entrada.ts).
//
// `conCondominio` arma la grilla de 3 × 3 cruces de pruebas/red-de-juguete.mjs
// (cuadras de ~100 m) con un condominio al este y una calle pública por detrás. Las
// calles del condominio son pasajes privados de estacionamiento, como en el de la ruta
// del 10-11: en ellos no se dejan paradas, así que sin buscar la entrada la parada
// quedaría en la calle de atrás.
//
//     0 — 1 — 2 ——————— 11
//     |   |   |          |
//     3 — 4 — 5 ═ 9      |
//     |   |   |   ║      |
//     6 — 7 — 8 ┄ 10     |
//             |          |
//             └———————— 12
//
//   ═ ║    el pasaje privado, 5 ═ 9 ║ 10: sale a la grilla por el cruce 5.
//   ┄      10 ═ 8, un segundo pasaje que sale al cruce 8 (solo en «con dos entradas»).
//   11—12  la calle pública de atrás. 8—12 pasa al sur del condominio, junto al fondo
//          del pasaje (10), sin cruzarse con él.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entregaEn, entradaDelCondominio, esInterna } from "@/lib/geo/red/entrada";
import { pegarALaRed } from "@/lib/geo/red/pegar";
import { apagarRed, cargarRed } from "@/lib/geo/red/grafo";
import { destinoParaNavegar } from "@/lib/geo/ruta-por-calles";
import { matrizConRumbo } from "@/lib/geo/red/matriz-con-rumbo";
import { esDireccionDeCondominio } from "@/lib/geo/geocoding/consulta";
import { en, grilla, PRIVADA, SIN_PARADA } from "./red-de-juguete.mjs";

const SERVICIO_SIN_PARADA = 7 | SIN_PARADA; // un pasaje de estacionamiento o una entrada de auto
const PASAJE_PRIVADO = SERVICIO_SIN_PARADA | PRIVADA;

// Direcciones inventadas sobre calles reales de Arica.
test("la dirección dice que es un condominio: una casa o un depto numerado, o «condominio»", () => {
  const si = [
    "Av. Santa María 2050 depto 304",
    "Las Acacias 1450 Dpto. 12",
    "Los Aromos 123 casa B",
    "Pasaje Los Pinos 880 casa 5",
    "Block 3 depto 12, Arica",
    "Torre A2, Av. Diego Portales 1050",
    "Condominio Parque Surire 125",
    "Cond. Los Portales 113",
    "Nueva Caledonia 910 15",
  ];
  const no = ["Chacabuco 500", "Pasaje Casa Blanca 123", "Pasaje Torre 1234", "Calle 2 977", "Maracaibo 1472 1472", "18 de Septiembre 1234, Arica", "", null];
  for (const d of si) assert.equal(esDireccionDeCondominio(d), true, d);
  for (const d of no) assert.equal(esDireccionDeCondominio(d), false, String(d));
});

/** La grilla con el condominio: 5 ═ 9 ║ 10 (y 10 ═ 8 si `dosEntradas`), y la calle de atrás. */
function conCondominio({ dosEntradas = false } = {}) {
  const nodos = [en(1, 2.6), en(2, 2.6), en(0, 3.2), en(2, 3.2)]; // 9, 10, 11, 12
  const aristas = [
    [5, 9, PASAJE_PRIVADO],
    [9, 10, PASAJE_PRIVADO],
    [2, 11],
    [11, 12],
    [8, 12],
    ...(dosEntradas ? [[10, 8, PASAJE_PRIVADO]] : []),
  ];
  return grilla(3, 3, { extra: { nodos, aristas } });
}
const cerca = (a, b, metros = 1) => Math.hypot((a.lat - b.lat) * 111_195, (a.lng - b.lng) * 105_400) <= metros;

test("una casa del condominio se entrega en la entrada, aunque la calle de atrás quede más cerca", () => {
  const { red, arista } = conCondominio();
  // El edificio: a 16 m del pasaje privado y a 47 m de la calle de atrás.
  const edificio = en(1.4, 2.75);
  assert.equal(red.desde[pegarALaRed(red, edificio).arista], 11, "sin entrada se pegaría a la calle de atrás");
  const e = entregaEn(red, edificio);
  assert.ok(e.entrada && cerca(e.entrada, en(1, 2)), `la entrada es el cruce 5, no ${JSON.stringify(e.entrada)}`);
  // La parada queda en una calle pública que llega a la entrada, en el extremo que la toca.
  assert.equal(esInterna(red, e.arista), false);
  assert.ok([arista(2, 5), arista(4, 5), arista(5, 8)].includes(e.arista), `arista ${e.arista}`);
  assert.equal(red.desde[e.arista] === 5 ? e.fraccion : 1 - e.fraccion, 0);
  assert.ok(cerca(entradaDelCondominio(red, edificio), en(1, 2)));

  // Y de la central (en 0—1) se llega por el frente, sin pasar por la calle de atrás.
  const m = matrizConRumbo(red, [
    { arista: arista(0, 1), fraccion: 0.5, libre: true },
    { arista: e.arista, fraccion: e.fraccion },
  ]);
  const ida = Math.min(...m.estadosDe[1].map((s) => m.metros[s]));
  assert.ok(ida < 330, `${ida.toFixed(0)} m: dio la vuelta por atrás`);
});

test("con dos entradas, la más cercana por dentro", () => {
  const { red } = conCondominio({ dosEntradas: true });
  // Sin portones en el mapa gana la salida más cercana por dentro: 108 m hasta la de 8 y
  // 130 m hasta la de 5.
  const e = entregaEn(red, en(1.6, 2.75));
  assert.ok(e.entrada && cerca(e.entrada, en(2, 2)), `la entrada es el cruce 8, no ${JSON.stringify(e.entrada)}`);
});

test("si la dirección dice que es un condominio, un block hasta 20 m más cerca de la calle de atrás se entrega en la entrada", () => {
  const { red } = conCondominio();
  // El block, pegado al muro: a 26 m de la calle de atrás y a 37 m de su pasaje. Sin la
  // dirección, el pasaje puede quedar hasta 2 m más lejos que la calle; con ella, hasta 20.
  const block = en(1.4, 2.95);
  assert.equal(entregaEn(red, block).entrada, null, "sin la dirección: la calle de atrás, como siempre");
  const conDepto = entregaEn(red, { ...block, direccion: "Los Aromos 1450 depto 21" });
  assert.ok(conDepto.entrada && cerca(conDepto.entrada, en(1, 2)), `la entrada es el cruce 5, no ${JSON.stringify(conDepto.entrada)}`);
  assert.equal(esInterna(red, conDepto.arista), false);
  // A 16 m de la calle de atrás y a 47 m del pasaje: con más de 20 m de diferencia, el
  // pasaje se toma como de otro lugar y la parada queda en la calle de atrás.
  assert.equal(entregaEn(red, { ...en(1.4, 3.05), direccion: "Los Aromos 1450 depto 21" }).entrada, null);
});

/** Otro condominio, con dos salidas a la grilla: el cruce 5 al norte y el 8 al sur.
 *  Sus portones pueden ser 9 (a 32 m de 5) y 12 (a 32 m de 8), pero en el mapa solo
 *  están los que van en `portones`.
 *
 *      5 ═ 9 ═ 10
 *              ║
 *      8 ═ 12 ═ 11
 */
function conPortones(portones) {
  const nodos = [en(1, 2.3), en(1, 2.6), en(2, 2.6), en(2, 2.3)]; // 9, 10, 11, 12
  const aristas = [
    [5, 9, PASAJE_PRIVADO],
    [9, 10, PASAJE_PRIVADO],
    [10, 11, PASAJE_PRIVADO],
    [11, 12, PASAJE_PRIVADO],
    [12, 8, PASAJE_PRIVADO],
  ];
  return grilla(3, 3, { extra: { nodos, aristas, portones } });
}

test("la entrada es la salida con portón más cercana a la casa; sin portón, la salida más cercana", () => {
  // Por dentro, la casa queda a 108 m de la salida sur (8) y a 130 m de la norte (5).
  const casa = { ...en(1.6, 2.75), direccion: "Los Aromos 1450 casa 7" };
  const entrada = (portones) => entregaEn(conPortones(portones).red, casa).entrada;
  assert.ok(cerca(entrada([]), en(2, 2)), "sin portones: la salida más cercana, la sur");
  assert.ok(cerca(entrada([9]), en(1, 2)), "portón solo al norte: la salida norte, aunque quede más lejos");
  assert.ok(cerca(entrada([12]), en(2, 2)), "portón solo al sur: la sur");
  assert.ok(cerca(entrada([9, 12]), en(2, 2)), "dos portones: el más cercano a la casa");
});

test("Navegar devuelve solo el punto, sin la dirección del pedido", () => {
  // La dirección viaja con la parada solo para decidir la entrada: no sale del teléfono.
  apagarRed(true);
  try {
    assert.deepEqual(destinoParaNavegar({ ...en(1, 1), direccion: "Los Aromos 1450 depto 21" }), en(1, 1));
  } finally {
    apagarRed(false);
  }
});

test("una casa en la calle queda como siempre", () => {
  const { red } = conCondominio();
  const casa = en(1.1, 0.5); // 11 m al sur de la calle 3—4
  const e = entregaEn(red, casa);
  const pegado = pegarALaRed(red, casa);
  assert.equal(e.entrada, null);
  assert.equal(e.arista, pegado.arista);
  assert.equal(e.fraccion, pegado.fraccion);
});

test("una casa con su propia entrada de auto queda en la calle, en la boca de esa entrada", () => {
  // Una entrada de auto de 21 m, del cruce 3 hacia el oeste hasta el cruce 9, y la casa al
  // fondo: a 6 m de la entrada de auto y a 26 m de la calle, así que cuenta como dentro.
  const { red } = grilla(3, 3, { extra: { nodos: [en(1, -0.2)], aristas: [[3, 9, SERVICIO_SIN_PARADA]] } });
  const e = entregaEn(red, en(0.97, -0.25));
  assert.ok(e.entrada && cerca(e.entrada, en(1, 0)), `la boca es el cruce 3, no ${JSON.stringify(e.entrada)}`);
  assert.equal(esInterna(red, e.arista), false);
});

test("Navegar: con el mapa de Arica cargado, la entrada del condominio; sin él, el punto de la casa", async (t) => {
  t.after(() => apagarRed(false));
  const red = await cargarRed();
  assert.ok(red, "no se cargó la red de Arica");
  // Un punto del mapa, no de una persona: el medio de una calle privada de 40 m o más,
  // en un condominio cuya entrada quede a más de 60 m en línea recta.
  let punto = null;
  let entrada = null;
  for (let k = 0; k < red.nAristas && !punto; k++) {
    if (!(red.codigo[k] & PRIVADA) || red.largo[k] < 40) continue;
    const medio = { lat: (red.lat[red.desde[k]] + red.lat[red.hasta[k]]) / 2, lng: (red.lng[red.desde[k]] + red.lng[red.hasta[k]]) / 2 };
    const e = entradaDelCondominio(red, medio);
    if (e && !cerca(e, medio, 60)) {
      punto = medio;
      entrada = e;
    }
  }
  assert.ok(punto, "no hay ningún condominio en la red de Arica");
  assert.deepEqual(destinoParaNavegar(punto), entrada);
  // Una casa en la calle: su punto, tal cual.
  const DIA = JSON.parse(readFileSync(new URL("./fixtures/matriz-tiempo-arica.json", import.meta.url), "utf8"));
  const enLaCalle = DIA.puntos.find((p) => !entradaDelCondominio(red, p));
  assert.deepEqual(destinoParaNavegar(enLaCalle), enLaCalle);
  // Con el mapa propio apagado (Diagnóstico), el punto de la casa.
  apagarRed(true);
  assert.deepEqual(destinoParaNavegar(punto), punto);
});
