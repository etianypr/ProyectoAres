// Spec 050, Cargar guía al 100 % del diseño del dueño. Lo que cambia de lógica:
//   · Revisar: «OF dudosa» y «Destino incompleto» se confirman antes de crear (revisar-lineas.ts);
//   · Ubicando: cada dirección avisa al buscarla y al quedar, para la lista «En vivo» y sus cifras
//     (ubicarCarga → alDireccion, contarDirecciones);
//   · Leyendo: la lectura de las fotos avisa su avance (foto n de m, líneas leídas) y se cancela
//     sin perder las fotos (leerFotosGuia → alAvanzar, senal, LecturaCancelada).
// Sin red ni cupo: los buscadores, la compresión y el `fetch` son dobles. Calles reales con
// números inventados.
import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

// ---------------------------------------------------------------------------
// Revisar: qué se confirma antes de crear
// ---------------------------------------------------------------------------
const { lineaMala, lineaPorConfirmar, lineaConProblema, motivoLinea, confirmacion } = await import(
  "@/lib/encomiendas/lectura/revisar-lineas"
);
const linea = (extra) => ({ of: "300000201", destino: "Pasaje Inventado 1234", dudosa: false, ...extra });

test("revisar: el destino sin número es «Destino incompleto» y se confirma antes de crear", () => {
  const sinNumero = linea({ destino: "Calle Dos s/n" });
  assert.equal(lineaMala(sinNumero), false, "no frena como una línea mala");
  assert.equal(lineaPorConfirmar(sinNumero), true);
  assert.equal(motivoLinea(sinNumero), "Destino incompleto");
  const confirmada = { ...sinNumero, ...confirmacion(sinNumero) };
  assert.equal(lineaPorConfirmar(confirmada), false);
  assert.equal(lineaConProblema(confirmada), false);
  // Un Plus Code trae números: no es incompleto.
  assert.equal(lineaPorConfirmar(linea({ destino: "GPG2+5H ARICA" })), false);
});

test("revisar: la OF dudosa del barrido se lee «OF dudosa» y «Confirmar» la deja firme", () => {
  const dudosa = linea({ porConfirmar: true });
  assert.equal(motivoLinea(dudosa), "OF dudosa");
  assert.deepEqual(confirmacion(dudosa), { porConfirmar: false });
  assert.equal(lineaPorConfirmar({ ...dudosa, ...confirmacion(dudosa) }), false);
});

test("revisar: las malas siguen como antes y no cuentan como por confirmar", () => {
  assert.equal(motivoLinea(linea({ of: "30O000201" })), "OF mal leída");
  assert.equal(motivoLinea(linea({ of: "" })), "Sin OF");
  assert.equal(motivoLinea(linea({ destino: "" })), "Sin destino");
  assert.equal(lineaPorConfirmar(linea({ destino: "" })), false);
  assert.equal(lineaConProblema(linea({ destino: "" })), true);
  assert.equal(motivoLinea(linea()), null);
});

test("revisar: una línea guardada antes, sin el campo nuevo, se sigue leyendo igual", () => {
  // Los borradores de antes no traen `sinNumeroVisto`.
  const vieja = { of: "300000202", destino: "Calle Ejemplo 56", dudosa: false };
  assert.equal(lineaConProblema(vieja), false);
});

// ---------------------------------------------------------------------------
// Ubicando: «En vivo»
// ---------------------------------------------------------------------------
const almacen = await import("@/lib/encomiendas/local/almacen");
const { ubicarCarga, contarDirecciones } = await import("@/lib/encomiendas/local/ubicar-carga");
const DIA = "2026-11-30";
let siguienteOf = 905000;

async function crear(n) {
  const lineas = Array.from({ length: n }, (_, i) => ({ of: String(siguienteOf++), destino: `San Marcos ${800 + i}` }));
  return (await almacen.crearDesdeGuia(lineas, DIA, { folio: null, origen: "guia_pegada" })).creados;
}
const puntoEn = (lat) => {
  const p = { direccion: "San Marcos", detalle: "Arica", lat, lng: -70.3, soloCalle: false, confianza: "exacta", coincideNumero: true, fuente: "google" };
  return { tipo: "exacta", candidatos: [p], elegida: p, advertencia: null };
};
const soloLaCalle = () => {
  const p = { direccion: "San Marcos", detalle: "Arica", lat: -18.47, lng: -70.3, soloCalle: true, confianza: "aproximada", coincideNumero: null, fuente: "osm" };
  return { tipo: "solo_calle", candidatos: [p], elegida: null, advertencia: "sin número" };
};
const sinRespuesta = { tipo: "no_encontrada", candidatos: [], elegida: null, advertencia: "x", sinRespuesta: true };

test("ubicando: cada dirección avisa «buscando» y después cómo quedó, en orden", async () => {
  const creados = await crear(3);
  const respuestas = [puntoEn(-18.41), soloLaCalle(), sinRespuesta];
  const avisos = [];
  await ubicarCarga(creados, {
    enLinea: () => true,
    ubicar: async (direccion) => respuestas[creados.findIndex((p) => p.direccion === direccion)],
    alDireccion: (a) => avisos.push(`${a.direccion}:${a.estado}`),
  });
  assert.deepEqual(avisos, [
    "San Marcos 800:buscando",
    "San Marcos 800:ubicada",
    "San Marcos 801:buscando",
    "San Marcos 801:solo_calle",
    "San Marcos 802:buscando",
    "San Marcos 802:sin_ubicar",
  ]);
});

test("ubicando: las cifras cuentan cómo quedó cada una, sin las que se siguen buscando", () => {
  const cuenta = contarDirecciones([
    { id: "a", direccion: "x", estado: "ubicada" },
    { id: "b", direccion: "x", estado: "ubicada" },
    { id: "c", direccion: "x", estado: "calle_repetida" },
    { id: "d", direccion: "x", estado: "buscando" },
    { id: "e", direccion: "x", estado: "sin_ubicar" },
  ]);
  assert.deepEqual(cuenta, { ubicada: 2, solo_calle: 0, calle_repetida: 1, sin_ubicar: 1 });
});

// ---------------------------------------------------------------------------
// Leyendo: avance y «Cancelar lectura»
// ---------------------------------------------------------------------------
// La compresión del navegador, como en lectura-fotos-guia.test.mjs.
globalThis.createImageBitmap = async (blob) => ({ width: 1000, height: 800, fuente: blob, close() {} });
globalThis.document = {
  createElement: () => {
    const lienzo = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: (imagen) => (lienzo.imagen = imagen) }),
      toBlob: (listo) => void lienzo.imagen.fuente.arrayBuffer().then((b) => listo(new Blob([new Uint8Array(b)], { type: "image/jpeg" }))),
    };
    return lienzo;
  },
};
/** El texto de cada foto (Cloud Vision): una línea de guía por foto. Con `demora`, la IA tarda. */
let demoraIA = 0;
// Cada archivo de prueba corre en su proceso: el fetch falso no hace falta devolverlo.
globalThis.fetch = async (url, init) => {
  const senal = init?.signal;
  if (url === "/api/texto") {
    const n = (await init.body.get("imagen").arrayBuffer()).byteLength;
    const texto = `OF:30000030${n} DESTINO:PASAJE INVENTADO 12${n}`;
    return new Response(JSON.stringify({ texto }), { status: 200, headers: { "content-type": "application/json" } });
  }
  assert.equal(url, "/api/lectura");
  await new Promise((listo, falla) => {
    const reloj = setTimeout(listo, demoraIA);
    senal?.addEventListener("abort", () => (clearTimeout(reloj), falla(new DOMException("Abortado", "AbortError"))), { once: true });
  });
  const guia = { folio: null, totalDeclarado: null, lineas: [{ of: "300000301", destino: "Pasaje Inventado 121" }] };
  return new Response(JSON.stringify({ tipo: "guia", guia }), { status: 200, headers: { "content-type": "application/json" } });
};
const { leerFotosGuia, LecturaCancelada } = await import("@/lib/encomiendas/local/lectura-cliente");
const foto = (bytes) => new Blob([new Uint8Array(bytes).fill(7)], { type: "image/jpeg" });

test("leyendo: avisa la foto que va y las líneas que ya salieron", async () => {
  demoraIA = 0;
  const avances = [];
  await leerFotosGuia([foto(1), foto(2), foto(3)], { ia: true, alAvanzar: (a) => avances.push(a) });
  assert.deepEqual(avances[0], { foto: 1, de: 3, lineas: 0 });
  assert.deepEqual(avances.at(-1), { foto: 3, de: 3, lineas: 3 }, "las tres fotos traían una línea cada una");
  // Las líneas nunca bajan y las fotos van en orden.
  for (let i = 1; i < avances.length; i++) {
    assert.ok(avances[i].lineas >= avances[i - 1].lineas);
    assert.ok(avances[i].foto >= avances[i - 1].foto);
  }
});

test("leyendo: «Cancelar lectura» corta la consulta y no es un error que mostrar", async () => {
  demoraIA = 500;
  const control = new AbortController();
  const lectura = leerFotosGuia([foto(1), foto(2)], { ia: true, senal: control.signal });
  await esperar(20);
  control.abort();
  await assert.rejects(lectura, (e) => e instanceof LecturaCancelada);
});

// Terreno (dueño, 2026-12-01): «Destino incompleto» no suma toques con la nómina física, y lo
// ya confirmado no se pierde al sumar otra foto o barrido.
const { vistasDeNomina } = await import("@/lib/encomiendas/lectura/revisar-lineas");
const { armarGuia } = await import("@/lib/encomiendas/lectura/guia");

test("nómina física: el destino sin número queda visto; con número o vacío, no se toca", () => {
  const [sinNumero, conNumero, vacio] = vistasDeNomina([
    { of: "300000501", destino: "PASAJE INVENTADO" },
    { of: "300000502", destino: "CALLE INVENTADA 1234" },
    { of: "300000503", destino: "" },
  ]);
  assert.equal(sinNumero.sinNumeroVisto, true);
  assert.equal(conNumero.sinNumeroVisto, undefined);
  // A medias (sin dirección) sigue frenando «Crear»: se completa con el papel o se borra.
  assert.equal(vacio.sinNumeroVisto, undefined);
  const [l] = armarGuia([sinNumero], null, null).lineas;
  assert.equal(lineaPorConfirmar(l), false, "no pide «Destino incompleto»");
});

test("«Destino incompleto» confirmado sigue confirmado al sumar otra foto", () => {
  const primera = armarGuia([{ of: "300000601", destino: "PASAJE INVENTADO" }], null, null).lineas;
  assert.equal(lineaPorConfirmar(primera[0]), true);
  const confirmada = { ...primera[0], ...confirmacion(primera[0]) };
  // Otra foto: la misma OF otra vez y una nueva. armarGuia junta todo de nuevo.
  const juntas = armarGuia([confirmada, { of: "300000601", destino: "PASAJE INVENTADO" }, { of: "300000602", destino: "CALLE INVENTADA 77" }], null, null).lineas;
  assert.equal(lineaPorConfirmar(juntas.find((x) => x.of === "300000601")), false);
});

// Sin AbortSignal.any (WebView vieja), el tope de tiempo sigue valiendo junto a «Cancelar».
const { tope } = await import("@/lib/comun/tope");
test("tope sin AbortSignal.any: corta por tiempo y también al cancelar", async () => {
  const any = AbortSignal.any;
  AbortSignal.any = undefined;
  try {
    const porTiempo = tope(20, new AbortController().signal);
    await esperar(60);
    assert.equal(porTiempo.aborted, true, "el reloj corta aunque la señal no se aborte");
    const control = new AbortController();
    const porCancelar = tope(10_000, control.signal);
    control.abort();
    assert.equal(porCancelar.aborted, true);
  } finally {
    AbortSignal.any = any;
  }
});
