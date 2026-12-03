// La foto de la etiqueta no sale del teléfono (spec 021, SC-001). El dueño: "no
// quiero que se envíen fotos a anthropic por temas legales de privacidad"
// (2026-11-07).
//
// Corre el `leerFotoEtiqueta` REAL dentro de una APK simulada: el puente de
// Capacitor contesta como ML Kit y el `fetch` global anota todo lo que intente
// salir. Lo que se afirma es que se leen el nombre, el teléfono y el pago, y
// que no hubo ni una consulta de red (ni /api/lectura ni /api/texto). Datos
// inventados (pruebas/fixtures/lectura/).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const TEXTO_ML_KIT = readFileSync(new URL("./fixtures/lectura/etiqueta-por-pagar.txt", import.meta.url), "utf8");

// --- La APK simulada: Capacitor la reconoce por `androidBridge` al importarse.
const alPlugin = [];
let respuestaMlKit = { texto: TEXTO_ML_KIT };
/** Si está, la segunda lectura (la foto chica) contesta esto. */
let segundaLectura = null;
globalThis.window = globalThis;
globalThis.androidBridge = {};
const mlKit = async (plugin, metodo, opciones) => {
  alPlugin.push({ plugin, metodo, opciones });
  return alPlugin.length === 2 && segundaLectura ? segundaLectura : respuestaMlKit;
};
globalThis.Capacitor = {
  PluginHeaders: [{ name: "Telefono", methods: [{ name: "leerTexto", rtype: "promise" }] }],
  nativePromise: mlKit,
};

// --- Lo del navegador que usa la compresión de la foto (foto.ts).
globalThis.createImageBitmap = async () => ({ width: 4000, height: 3000, close() {} });
globalThis.document = {
  createElement: () => ({
    getContext: () => ({ drawImage() {} }),
    toBlob: (listo) => listo(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" })),
  }),
};
globalThis.FileReader = class {
  readAsDataURL(blob) {
    void blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type};base64,${Buffer.from(b).toString("base64")}`;
      this.onload?.();
    });
  }
};

// --- Todo lo que intente salir a la red queda anotado.
const salidas = [];
globalThis.fetch = async (url) => {
  salidas.push(String(url));
  throw new Error("la etiqueta no puede salir a la red");
};

const { leerFotoEtiqueta, ErrorLectura } = await import("@/lib/encomiendas/local/lectura-cliente");
const { esApp } = await import("@/lib/nativo/entorno");

const FOTO = new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" });

test.beforeEach(() => {
  alPlugin.length = 0;
  salidas.length = 0;
  respuestaMlKit = { texto: TEXTO_ML_KIT };
  segundaLectura = null;
  globalThis.Capacitor.nativePromise = mlKit;
});

test("la APK simulada se reconoce como APK", () => {
  assert.equal(esApp(), true);
});

test("la etiqueta se lee con ML Kit en el teléfono, sin ninguna consulta de red", async () => {
  const e = await leerFotoEtiqueta(FOTO);

  assert.deepEqual(salidas, [], "la foto o su texto salieron a la red");
  // Dos lecturas (la foto a 2400 y a 1600 px): manda la precisión (el dueño, 2026-11-08).
  assert.equal(alPlugin.length, 2);
  assert.ok(alPlugin.every((l) => l.plugin === "Telefono" && l.metodo === "leerTexto"));

  assert.equal(e.destinatario, "JUAN PEREZ SOTO");
  assert.equal(e.telefono, "+56912345678");
  assert.deepEqual([e.porPagar, e.montoPorPagar], [true, 12990]);
  assert.equal(e.ofImpresa, "200000002", "la OF impresa sirve para rechazar la foto de otra etiqueta");
});

test("si ML Kit no lee nada, se ofrece pegar el texto; la foto tampoco sale a la red", async () => {
  respuestaMlKit = { texto: "   " };
  await assert.rejects(
    () => leerFotoEtiqueta(FOTO),
    (e) => e instanceof ErrorLectura && e.estado === 422 && /pega el texto/.test(e.message),
  );
  assert.deepEqual(salidas, []);
});

test("si el lector del teléfono falla, no hay respaldo en la nube", async () => {
  globalThis.Capacitor.nativePromise = async () => {
    throw new Error("ML Kit no disponible");
  };
  await assert.rejects(() => leerFotoEtiqueta(FOTO), ErrorLectura);
  assert.deepEqual(salidas, [], "sin ML Kit, la foto no puede ir a Cloud Vision ni a la IA");
});

test("si las dos lecturas no coinciden en el teléfono, queda por revisar (sin red)", async () => {
  segundaLectura = { texto: TEXTO_ML_KIT.replace("9 1234 5678", "9 1234 5679") };
  const e = await leerFotoEtiqueta(FOTO);
  assert.equal(e.telefono, "+56912345678", "manda la foto grande");
  assert.ok(e.dudosos.includes("telefono"));
  assert.deepEqual(salidas, []);
});

test("APK 1.17.0: la foto pide probar la etiqueta girada y, con las cajas, lee las dos columnas en orden", async () => {
  const r = (texto, x, y, ancho = 300) => ({ texto, x, y, ancho, alto: 30 });
  // REMITENTE y DESTINATARIO lado a lado, en el orden cruzado en que los da ML Kit.
  const renglones = [
    r("REMITENTE:", 0, 0), r("DESTINATARIO:", 400, 0),
    r("TIENDA SPA", 0, 40), r("ANA ROJAS", 400, 40),
    r("Tel 988887777", 0, 80), r("Tel 912345678", 400, 80),
    r("CONTADO", 400, 120),
  ];
  respuestaMlKit = { texto: renglones.map((x) => x.texto).join("\n"), renglones, giro: 0 };
  const e = await leerFotoEtiqueta(FOTO);
  assert.ok(alPlugin.every((l) => l.opciones.girar === true), "la etiqueta se pide con giro");
  assert.equal(e.destinatario, "ANA ROJAS");
  assert.equal(e.telefono, "+56912345678");
});

test("APK 1.17.0: un teléfono con un dígito dudoso en la foto (un brillo) no se toma de esa lectura", async () => {
  const r = (texto, x, y, extra = {}) => ({ texto, x, y, ancho: 300, alto: 30, ...extra });
  const dudoso = { numeros: [{ texto: "912345678", confianzas: [0.9, 0.9, 0.9, 0.3, 0.9, 0.9, 0.9, 0.9, 0.9] }] };
  const renglones = [r("DESTINATARIO: ANA ROJAS", 0, 0), r("Tel. 912345678", 0, 40, dudoso), r("CONTADO", 0, 80)];
  respuestaMlKit = { texto: renglones.map((x) => x.texto).join("\n"), renglones, giro: 0 };
  const e = await leerFotoEtiqueta(FOTO);
  assert.equal(e.destinatario, "ANA ROJAS");
  assert.equal(e.telefono, null, "por revisar: mejor sin teléfono que con el de otra persona");
});

test("una lectura de la foto con el teléfono tapado por dudoso deja el teléfono por revisar, aunque la otra lo traiga (revisión 2026-12-02)", async () => {
  // La grande lee bien el número pero con un dígito dudoso (se tapa); la chica lo lee mal y segura.
  const r = (texto, x, y, extra = {}) => ({ texto, x, y, ancho: 300, alto: 30, ...extra });
  const conf = (dudoso) => ({ numeros: [{ texto: dudoso ? "912345678" : "912315678", confianzas: Array.from({ length: 9 }, (_, i) => (dudoso && i === 4 ? 0.4 : 0.9)) }] });
  const grande = [r("DESTINATARIO: ANA ROJAS", 0, 0), r("Tel. 912345678", 0, 40, conf(true)), r("CONTADO", 0, 80)];
  const chica = [r("DESTINATARIO: ANA ROJAS", 0, 0), r("Tel. 912315678", 0, 40, conf(false)), r("CONTADO", 0, 80)];
  respuestaMlKit = { texto: grande.map((x) => x.texto).join("\n"), renglones: grande, giro: 0 };
  segundaLectura = { texto: chica.map((x) => x.texto).join("\n"), renglones: chica, giro: 0 };
  const e = await leerFotoEtiqueta(FOTO);
  assert.ok(e.dudosos.includes("telefono"), "por revisar: una lectura lo tapó");
  // Al pedido va sin lo dudoso (sesion-viva.ts): el número de la otra lectura no se guarda.
  const { sinLoDudoso } = await import("@/lib/encomiendas/lectura/etiqueta/sesion-viva");
  assert.equal(sinLoDudoso(e).telefono, null);
});
