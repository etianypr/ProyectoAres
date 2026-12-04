// Mide las lecturas de los escáneres sin teléfono, sin red y sin datos de nadie (dueño,
// 2026-12-01: «itera los escáneres por si están bien hechos y dan las mejores lecturas»).
//
//   npm run medir:lectura                     etiquetas y nómina, 20 pilas / barridos
//   npm run medir:lectura -- --corridas=5     menos corridas
//   npm run medir:lectura -- --solo=etiqueta  (o nomina)
//
// Etiqueta: pilas inventadas pasadas por la cámara (pruebas/etiqueta-sintetica.mjs) y leídas como
// en use-escaner-vivo.ts. La cifra que manda es «equivocados»: un dato guardado distinto del
// impreso (el teléfono o el monto de otra persona) tiene que ser 0. Después, cuántas cajas
// quedan completas y en cuántos cuadros. Para comparar un cambio: correrlo antes y después; el
// hash corto dice si cambió algo de lo guardado.
import { createHash } from "node:crypto";
import { pasarPila, pasarPorCamara, pilaInventada } from "../pruebas/etiqueta-sintetica.mjs";

const USO = "uso: npm run medir:lectura [-- --corridas=N] [--solo=etiqueta|nomina]";
let corridas = 20;
let solo = null;
for (const a of process.argv.slice(2)) {
  if (/^--corridas=[1-9]\d*$/.test(a)) corridas = Number(a.split("=")[1]);
  else if (/^--solo=(etiqueta|nomina)$/.test(a)) solo = a.split("=")[1];
  else {
    console.error(`no entiendo «${a}»\n${USO}`);
    process.exit(1);
  }
}

const hash = (x) => createHash("sha1").update(JSON.stringify(x)).digest("hex").slice(0, 8);
const mediana = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0);
const p90 = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.9)] : 0);
const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)} %`;

export function medirEtiquetas(n = corridas, opciones = {}) {
  const total = { cajas: 0, completas: 0, nunca: 0, cuadros: [], equivocados: {}, faltan: {}, malAbiertas: { inventada: 0, otraCaja: 0 } };
  const guardado = [];
  for (let k = 0; k < n; k++) {
    const pila = pilaInventada(40, 100 + k, opciones.pila);
    const cuadros = pasarPorCamara(pila, { semilla: 300 + k, ...opciones.camara });
    const { pedidos, cifras } = pasarPila(pila, cuadros, opciones.lectura);
    total.cajas += cifras.cajas;
    total.completas += cifras.completas;
    total.nunca += cifras.nunca;
    total.malAbiertas.inventada += cifras.malAbiertas.inventada;
    total.malAbiertas.otraCaja += cifras.malAbiertas.otraCaja;
    total.cuadros.push(...cifras.cuadrosALeida);
    for (const [c, v] of Object.entries(cifras.equivocados)) total.equivocados[c] = (total.equivocados[c] ?? 0) + v;
    for (const [c, v] of Object.entries(cifras.faltan)) total.faltan[c] = (total.faltan[c] ?? 0) + v;
    guardado.push([...pedidos.entries()]);
  }
  return { ...total, hash: hash(guardado) };
}

/** «normal»: lo de un día cualquiera. «difícil»: brillo fuerte, más dígitos mal, más cuadros movidos. */
export const ESCENARIOS = {
  normal: {},
  dificil: { camara: { ruido: { brillo: 0.55, digito: 0.05, sinCodigo: 0.25, renglon: 0.15 } } },
  // La APK 1.16.0, la que tiene hoy el V2430: sin la caja de cada código.
  "normal, APK 1.16": { camara: { sinCajas: true } },
  // Cajas de costado y la anterior todavía a la vista al lado.
  "pila revuelta": { pila: { costado: 0.12 }, camara: { alLado: 0.4 } },
  "pila revuelta, APK 1.16": { pila: { costado: 0.12 }, camara: { alLado: 0.4, sinCajas: true } },
  // El código mal leído en 1 de cada 20 cuadros (o 1 de cada 7), la mitad de las veces la misma
  // mala lectura de esa caja (dueño, 2026-12-03: una OF inventada parecida a la leída).
  "códigos mal leídos": { camara: { ruido: { codigoMal: 0.05 } } },
  "códigos muy mal leídos": { camara: { ruido: { codigoMal: 0.15 } } },
  // De lejos el teléfono no se lee (letra chica) y el conductor acerca la cámara al bloque del destinatario, sin
  // el código ni la OF impresa a la vista (dueño, 2026-12-03: «acerco y sigue sin leerlo»).
  "letra chica, se acerca": { camara: { ruido: { telLejos: 1 }, deCerca: 8 } },
};

function informeEtiquetas(nombre, opciones) {
  const t0 = performance.now();
  const m = medirEtiquetas(corridas, opciones);
  const ms = performance.now() - t0;
  const eq = Object.values(m.equivocados).reduce((a, b) => a + b, 0);
  console.log(`\nEtiquetas, ${nombre} · ${corridas} pilas de 40 cajas (${m.cajas} cajas) · ${ms.toFixed(0)} ms · hash ${m.hash}`);
  console.log(`  equivocados   ${eq}  (${Object.entries(m.equivocados).map(([c, v]) => `${c} ${v}`).join(", ")})`);
  console.log(`  completas     ${m.completas} de ${m.cajas} (${pct(m.completas, m.cajas)}) · nunca abiertas ${m.nunca}`);
  console.log(`  abiertas por un código mal leído  ${m.malAbiertas.inventada} con una OF inventada · ${m.malAbiertas.otraCaja} con la de otra caja`);
  console.log(`  cuadros a «Leída»  mediana ${mediana(m.cuadros)} · p90 ${p90(m.cuadros)}`);
  console.log(`  sin guardar   ${Object.entries(m.faltan).map(([c, v]) => `${c} ${v}`).join(", ")}`);
}

if (solo !== "nomina") for (const [nombre, opciones] of Object.entries(ESCENARIOS)) informeEtiquetas(nombre, opciones);

// ------------------------------------------------------------------------------- nómina
// La nómina inventada (pruebas/barrido-sintetico.mjs) barrida como en use-barrido-nomina.ts. Lo que
// manda: una OF firme que no está en la hoja, un destino firme con otro número de casa y el nombre
// de una persona dentro del destino (iría a los buscadores) tienen que ser 0.
const { barrer, hojaDe, nominaInventada } = await import("../pruebas/barrido-sintetico.mjs");
const bn = await import("@/lib/encomiendas/lectura/barrido-nomina");
const { sumarCuadroAlBarrido, resultadoDelBarrido } = await import("@/lib/encomiendas/lectura/votos-barrido");

// Los apellidos de los nombres inventados (barrido-sintetico.mjs); «MARIA» no: es AV SANTA MARIA.
const NOMBRES_HOJA = /PEREZ|ROJAS|TAPIA|MUNOZ|DIAZ|ANA SOTO/;
const limpio = (t) => (t ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const sinNumero = (t) => limpio((t ?? "").replace(/\d+/g, ""));

export const ESCENARIOS_NOMINA = {
  boleta: {},
  "vecinos y números de casa": { nomina: { vecinos: 0.3 }, barrido: { casa: 0.03 } },
  "cámara cerca": { barrido: { altoCuadro: 640, paso: 45 } },
  "cámara cerca con vecinos": { nomina: { vecinos: 0.3 }, barrido: { altoCuadro: 640, paso: 45 } },
  "papel inclinado": { barrido: { inclinado: 0.1 } },
  "calles con FORMA/VALOR": { nomina: { calles: ["PLATAFORMA", "PASAJE REFORMA", "LOS VALORES", "21 DE MAYO", "BOLOGNESI"] } },
};

export function medirNomina(n = corridas, { nomina: on = {}, barrido: ob = {} } = {}) {
  const t = { encargos: 0, firmesBien: 0, porConfirmar: 0, perdidos: 0, ofEquivocada: 0, casaEquivocada: 0, destinoEquivocado: 0, nombreEnDestino: 0 };
  const salida = [];
  for (let k = 0; k < n; k++) {
    const hoja = nominaInventada(60, 36 + k, on);
    const cuadros = barrer(hojaDe(hoja), { semilla: 7 + k, ...ob });
    let votos = { porFilas: bn.votosNominaVacios(), comoLlegan: bn.votosNominaVacios() };
    for (const c of cuadros) votos = sumarCuadroAlBarrido(votos, c.renglones);
    const r = resultadoDelBarrido(votos);
    const porOf = new Map(hoja.map((e) => [e.of, e]));
    const vistas = new Set();
    for (const l of r.lista) {
      if (l.destino && NOMBRES_HOJA.test(l.destino.toUpperCase())) t.nombreEnDestino++;
      if (l.estado !== "firme") {
        if (porOf.has(l.of)) t.porConfirmar++;
        vistas.add(l.of);
        continue;
      }
      vistas.add(l.of);
      const e = porOf.get(l.of);
      if (!e) t.ofEquivocada++;
      else if (limpio(l.destino) === limpio(e.destino)) t.firmesBien++;
      else if (sinNumero(l.destino) === sinNumero(e.destino)) t.casaEquivocada++;
      else t.destinoEquivocado++;
    }
    t.encargos += hoja.length;
    t.perdidos += hoja.filter((e) => !vistas.has(e.of)).length;
    salida.push(r.lista.map((l) => [l.of, l.destino, l.estado]));
  }
  return { ...t, hash: hash(salida) };
}

function informeNomina(nombre, opciones) {
  const t0 = performance.now();
  const m = medirNomina(corridas, opciones);
  const ms = performance.now() - t0;
  console.log(`\nNómina, ${nombre} · ${corridas} hojas de 60 encargos (${m.encargos}) · ${ms.toFixed(0)} ms · hash ${m.hash}`);
  console.log(`  equivocados   OF ${m.ofEquivocada} · número de casa ${m.casaEquivocada} · otro destino ${m.destinoEquivocado} · nombre en el destino ${m.nombreEnDestino}`);
  console.log(`  firmes bien   ${m.firmesBien} (${pct(m.firmesBien, m.encargos)}) · por confirmar ${m.porConfirmar} · perdidos ${m.perdidos}`);
}

if (solo !== "etiqueta") for (const [nombre, opciones] of Object.entries(ESCENARIOS_NOMINA)) informeNomina(nombre, opciones);
