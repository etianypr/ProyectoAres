// La foto del paquete apenas la caja es del día (dueño, 2026-12-03: «no sirve que las fotos las
// tomes siempre que se lea todos los parámetros, si sabemos que existe en la ruta ya debería
// tomarla instantáneamente»). Corre el `pedirFotoAlAbrir` REAL en una APK simulada: el plugin
// `EscanerVivo` contesta la foto del cuadro con los códigos que leyó, y la base es IndexedDB en
// memoria. Se fija: se guarda solo si es de esta etiqueta, se vuelve a pedir si el cuadro era de
// otra (hasta un tope), no se pisa la foto que el pedido ya tenía y nada sale a la red. Datos
// inventados.
import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";

/** Lo que devuelve cada `capturar`, en orden (el cuadro siguiente al pedido). */
const fotos = [];
let capturas = 0;
globalThis.window = globalThis;
globalThis.androidBridge = {};
globalThis.Capacitor = {
  PluginHeaders: [{ name: "EscanerVivo", methods: [{ name: "capturar", rtype: "promise" }] }],
  nativePromise: async (plugin, metodo) => {
    if (plugin !== "EscanerVivo" || metodo !== "capturar") throw new Error(`no esperado: ${plugin}.${metodo}`);
    capturas++;
    const siguiente = fotos.shift();
    if (!siguiente) throw new Error("sin_camara");
    return { imagen: Buffer.from([0xff, 0xd8, 0xff]).toString("base64"), ...siguiente };
  },
};
// La compresión del navegador (foto.ts).
globalThis.createImageBitmap = async () => ({ width: 1600, height: 900, close() {} });
globalThis.document = {
  createElement: () => ({
    getContext: () => ({ drawImage() {} }),
    toBlob: (listo) => listo(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" })),
  }),
};
const salidas = [];
globalThis.fetch = async (url) => {
  salidas.push(String(url));
  throw new Error("la foto no sale a la red");
};

const almacen = await import("@/lib/encomiendas/local/almacen");
const idb = await import("@/lib/encomiendas/local/idb");
const { leerCodigoEtiqueta } = await import("@/lib/encomiendas/lectura/codigo-barras");
const { pedirFotoAlAbrir } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/guardar-etiqueta-viva");

const HOY = "2026-12-03";
const A = "200000101";
const B = "200000102";
const codigoDe = (of) => `92000022560000${of}001`;

test.beforeEach(async () => {
  for (const store of Object.values(idb.STORES)) await idb.escribir([store], ({ vaciar }) => vaciar(store));
  fotos.length = 0;
  capturas = 0;
  await almacen.crearDesdeGuia([A, B].map((of, i) => ({ of, destino: `21 DE MAYO ${901 + i}` })), HOY, { folio: null, origen: "guia_pegada" });
});

/** La caja recién abierta, como la deja `abrir` del escáner en vivo. */
async function abierta(of) {
  const r = await almacen.aplicarLecturaEtiqueta(HOY, { ...leerCodigoEtiqueta(codigoDe(of)), escaneo: true });
  return { codigo: leerCodigoEtiqueta(codigoDe(of)), r, votos: null, inicio: 0, ultimoCodigo: 0, leida: false, tics: 0, mayorHueco: 0 };
}

async function pedir(e, delCuadro = true) {
  let avisos = 0;
  pedirFotoAlAbrir(e, delCuadro, () => avisos++);
  await e.fotoAlAbrir;
  return avisos;
}

test("al abrir la caja del día se guarda su foto, sin esperar a leer el nombre ni el teléfono", async () => {
  const e = await abierta(A);
  fotos.push({ codigos: [codigoDe(A)], texto: "" });
  assert.equal(await pedir(e), 1, "avisa para recargar el día");
  const pedido = (await almacen.leerPedidos(HOY)).find((p) => p.of === A);
  assert.ok(pedido.fotoId, "el pedido quedó con su foto");
  assert.equal(e.r.pedido.fotoId, pedido.fotoId, "la caja en curso la sabe: al cerrarla no se saca otra");
  assert.equal(e.fotoAlAbrir, undefined);
  assert.deepEqual(salidas, []);
});

test("el cuadro de la foto era de otra caja (u otro código): no se guarda y se pide de nuevo, hasta un tope", async () => {
  const e = await abierta(A);
  // La caja de al lado y un cuadro sin código ni OF impresa: ninguno es de A.
  fotos.push({ codigos: [codigoDe(B)], texto: "" }, { codigos: [], texto: "DESTINATARIO: ANA" });
  assert.equal(await pedir(e), 0);
  assert.equal(await pedir(e), 0);
  assert.ok(!(await almacen.leerPedidos(HOY)).find((p) => p.of === A).fotoId, "la foto de B no queda en A");
  // Sin código pero con su OF impresa, es suya.
  fotos.push({ codigos: [], texto: `O.F. ${A}\nDESTINATARIO: ANA ROJAS` });
  assert.equal(await pedir(e), 1);
  // Ya con foto, no se pide más; y una caja que no la consigue se rinde a los INTENTOS_FOTO.
  const antes = capturas;
  await pedir(e);
  assert.equal(capturas, antes);
  const otra = await abierta(B);
  for (let i = 0; i < 10; i++) {
    fotos.push({ codigos: [codigoDe(A)], texto: "" });
    await pedir(otra);
  }
  assert.ok(capturas - antes <= 4, `pidió ${capturas - antes} fotos`);
});

test("no se pisa la foto que el pedido ya tenía, ni se saca con una APK sin la foto del cuadro", async () => {
  const e = await abierta(A);
  fotos.push({ codigos: [codigoDe(A)], texto: "" });
  await pedir(e);
  const primera = e.r.pedido.fotoId;
  // El bulto 2, o la misma caja leída otra vez: ya tiene foto.
  const otraVez = await abierta(A);
  fotos.push({ codigos: [codigoDe(A)], texto: "" });
  await pedir(otraVez);
  assert.equal((await almacen.leerPedidos(HOY)).find((p) => p.of === A).fotoId, primera);
  // APK anterior a la 1.13.0: la foto en alta congelaba la cámara; sale al cerrar, como antes.
  const vieja = await abierta(B);
  const antes = capturas;
  await pedir(vieja, false);
  assert.equal(capturas, antes);
});
