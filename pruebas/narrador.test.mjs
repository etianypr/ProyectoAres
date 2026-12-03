// El cierre de una parada (dueño, 2026-12-02): el narrador dice «{dirección} para {nombre}»
// en palabras que una voz pronuncia bien, los sonidos elegidos en la maqueta y la preferencia del
// narrador guardada en el teléfono. Direcciones de calles reales con números y nombres inventados.
import test from "node:test";
import assert from "node:assert/strict";

const { fraseNarrador, direccionParaDecir } = await import(
  "@/app/(conductor)/conductor/encomiendas/_hooks/frase-narrador"
);

test("dice «{dirección} para {nombre}», nada más (dueño, 2026-12-02)", () => {
  assert.equal(
    fraseNarrador({ direccion: "AVENIDA SANTA MARIA 2350, ARICA", nombre: "CAMILA ROJAS" }),
    "Avenida Santa Maria 2350 para Camila Rojas.",
  );
});

test("las abreviaturas de la guía se dicen enteras y sin «Arica» al final", () => {
  assert.equal(direccionParaDecir("AV. 18 DE SEPTIEMBRE 1520 ARICA"), "Avenida 18 de Septiembre 1520");
  assert.equal(direccionParaDecir("PJE LAS ACACIAS N° 77"), "Pasaje las Acacias Número 77");
  assert.equal(direccionParaDecir("PSJE. 1 #345 DPTO 12"), "Pasaje 1 Número 345 Departamento 12");
  assert.equal(direccionParaDecir("TUCAPEL S/N, Arica, Chile"), "Tucapel Sin Número");
});

test("un Plus Code no se lee, y sin nombre no hay «para»", () => {
  assert.equal(direccionParaDecir("GM9Q+QFG ARICA"), null);
  assert.equal(fraseNarrador({ direccion: "GM9Q+QFG ARICA", nombre: "JORGE MUÑOZ" }), "Para Jorge Muñoz.");
  assert.equal(fraseNarrador({ direccion: "GM9Q+QFG ARICA", nombre: "" }), null, "nada que decir");
  assert.equal(fraseNarrador({ direccion: "CHAPIQUIÑA 845", nombre: "  " }), "Chapiquiña 845.");
});

// ------------------------------------------------- los sonidos
const notas = [];
class AudioContextFalso {
  currentTime = 0;
  state = "running";
  destination = {};
  resume() {}
  createDynamicsCompressor() {
    return { threshold: { value: 0 }, ratio: { value: 0 }, connect: (x) => x };
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }, connect: (x) => x };
  }
  createOscillator() {
    const o = { type: "", frequency: { value: 0 }, connect: (x) => x, start: (t) => notas.push({ f: o.frequency.value, t }), stop() {} };
    return o;
  }
}
globalThis.window = { AudioContext: AudioContextFalso };
const { NOTAS } = await import("@/lib/comun/marimba");
const { sonarCierre } = await import("@/lib/comun/sonidos-parada");
const { celebrarCierre, alCelebrar } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/celebrar");

/** Las fundamentales en orden (sin el armónico de la madera). */
const melodia = () =>
  notas
    .filter((n) => Object.values(NOTAS).some((f) => Math.abs(f - n.f) < 0.01))
    .sort((a, b) => a.t - b.t)
    .map((n) => n.f);

test("entregado: la marimba sube y termina en el do de arriba", () => {
  notas.length = 0;
  sonarCierre("entregado");
  const m = melodia();
  assert.deepEqual(m.slice(0, 4), [NOTAS.sol5, NOTAS.do6, NOTAS.mi6, NOTAS.sol6]);
  assert.ok(m.slice(4).includes(NOTAS.do7));
});

test("pendiente: toc-toc, dos golpes iguales; descartado: dos notas que bajan", () => {
  notas.length = 0;
  sonarCierre("pendiente");
  assert.deepEqual(melodia(), [NOTAS.sol5, NOTAS.sol5]);
  notas.length = 0;
  sonarCierre("no_entregado");
  assert.deepEqual(melodia(), [NOTAS.mi5, NOTAS.do5]);
});

test("celebrar suena y avisa al sello; uno borrado ya no se entera", () => {
  const vistos = [];
  const borrar = alCelebrar((c) => vistos.push(c));
  notas.length = 0;
  celebrarCierre("entregado");
  assert.deepEqual(vistos, ["entregado"]);
  assert.ok(notas.length > 0, "sonó");
  borrar();
  celebrarCierre("pendiente");
  assert.deepEqual(vistos, ["entregado"]);
});

// ------------------------------------------------- la preferencia del narrador
const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => guardado.set(k, String(v)),
  removeItem: (k) => guardado.delete(k),
};
const narrador = await import("@/lib/nativo/narrador");

test("el narrador viene encendido a 1,25 y recuerda lo que se elige", () => {
  assert.equal(narrador.VELOCIDAD_NARRADOR, 1.25);
  assert.equal(narrador.narradorEncendido(), true);
  narrador.encenderNarrador(false);
  assert.equal(narrador.narradorEncendido(), false);
  narrador.encenderNarrador(true);
  assert.equal(narrador.narradorEncendido(), true);
  assert.equal(narrador.vozDelNarrador(), null, "sin elegir: la primera de la lista");
  narrador.elegirVozDelNarrador("es-us-x-esd-local");
  assert.equal(narrador.vozDelNarrador(), "es-us-x-esd-local");
});

test("fuera de la APK y sin voz en el navegador, no hay narrador ni se rompe nada", async () => {
  assert.equal(await narrador.vocesDelNarrador(), null);
  assert.equal(await narrador.decirConNarrador("Tucapel 1210 para Matías Fuentes."), false);
});
