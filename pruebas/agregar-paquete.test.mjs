// «Agregar como pedido» con un paquete que no está en el día (dueño, 2026-12-02: «si no se
// ubicaba la dirección no se podía guardar»): el paquete en la mano entra Sin ubicar cuando ningún
// mapa conoce su dirección o no hay conexión, con su bulto contado, y se corrige después en
// «Pedidos fuera de la ruta». Con lugares para elegir, se elige. Sin red (fetch que falla, como sin
// conexión), con fake-indexeddb. OF, nombres y direcciones inventados.
import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";

// Antes de importar nada que ubique: sin conexión, ningún buscador contesta.
globalThis.fetch = async () => {
  throw new TypeError("Failed to fetch");
};

const { avisoAlEscaner, avisoSinUbicar, esPaqueteEnMano } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/paquete-en-mano");
const { cobroAGuardar, cobroInicial } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/por-pagar");

test("el cobro del paquete se guarda con lo que se leyó; «No se cobra» es solo el de a mano (dueño, 2026-12-02)", () => {
  assert.equal(cobroInicial(null), "no", "a mano: «No se cobra» por defecto");
  assert.equal(cobroInicial({ porPagar: true }), "si");
  assert.equal(cobroInicial({ porPagar: false }), "no");
  assert.equal(cobroInicial({ porPagar: null }), null, "sin leer: ninguno marcado");
  assert.deepEqual(cobroAGuardar(null, null), { porPagar: null, montoPorPagar: null }, "sin tocar, queda sin leer");
  assert.deepEqual(cobroAGuardar("si", 12990), { porPagar: true, montoPorPagar: 12990 });
  assert.deepEqual(cobroAGuardar("no", 12990), { porPagar: false, montoPorPagar: null }, "el monto vale solo si se cobra");
});
const almacen = await import("@/lib/encomiendas/local/almacen");
const idb = await import("@/lib/encomiendas/local/idb");
const { leerCodigoEtiqueta } = await import("@/lib/encomiendas/lectura/codigo-barras");
const { lugarPorResolver, problemasDelPedido } = await import("@/lib/encomiendas/problemas");
const { ubicarDireccion } = await import("@/lib/geo/geocoding");

const HOY = "2026-12-02";
const OF = "300000777";
const CODIGO = `92000022561467${OF}001`;

test.beforeEach(async () => {
  for (const store of Object.values(idb.STORES)) await idb.escribir([store], ({ vaciar }) => vaciar(store));
});

test("paquete en la mano: el de la etiqueta o la OF buscada; no al corregir ni los siguientes de la tanda", () => {
  assert.equal(esPaqueteEnMano({ editando: false, conEtiqueta: true, of: OF }), true);
  assert.equal(esPaqueteEnMano({ editando: false, conEtiqueta: false, ofInicial: OF, of: OF }), true);
  // La OF buscada con ceros o espacios es la misma.
  assert.equal(esPaqueteEnMano({ editando: false, conEtiqueta: false, ofInicial: "0300 000 777", of: OF }), true);
  assert.equal(esPaqueteEnMano({ editando: false, conEtiqueta: false, ofInicial: OF, of: "300000778" }), false, "le cambiaron la OF");
  assert.equal(esPaqueteEnMano({ editando: false, conEtiqueta: false, ofInicial: OF, of: null }), false, "siguiente de la tanda");
  assert.equal(esPaqueteEnMano({ editando: false, conEtiqueta: false, of: null }), false, "Nuevo pedido a mano");
  assert.equal(esPaqueteEnMano({ editando: true, conEtiqueta: true, of: OF }), false);
});

test("sin ningún lugar se guarda Sin ubicar y lo dice; con lugares para elegir, no", () => {
  // Corto (dueño, 2026-12-02: «mucho texto»).
  assert.equal(avisoSinUbicar({ candidatos: [] }, true), "Agregado sin ubicar: No aparece en el mapa");
  assert.equal(avisoSinUbicar({ candidatos: [], sinRespuesta: true }, true), "Agregado sin ubicar: Sin conexión");
  assert.equal(avisoSinUbicar({ candidatos: [{ lat: -18.47, lng: -70.3 }] }, true), null, "se elige el lugar");
  assert.equal(avisoSinUbicar({ candidatos: [] }, false), null, "un pedido a mano sigue pidiendo una dirección que exista");
  // Corregir uno que ya estaba Sin ubicar (el nombre, el cobro) no se traba (revisión 2026-12-02).
  assert.equal(avisoSinUbicar({ candidatos: [], sinRespuesta: true }, false, true), "Sigue sin ubicar: Sin conexión");
  assert.equal(avisoSinUbicar({ candidatos: [{ lat: -18.47, lng: -70.3 }] }, false, true), null, "con lugares, se elige");
});

test("al volver al escáner: Sin ubicar si quedó así; si no, «Pedido agregado» sin los avisos del teléfono", () => {
  assert.equal(avisoAlEscaner("Agregado sin ubicar: Sin conexión"), "Agregado sin ubicar: Sin conexión");
  assert.equal(avisoAlEscaner("Teléfono sin validar: Falta el teléfono del destinatario."), "Pedido agregado");
  assert.equal(avisoAlEscaner(null), "Pedido agregado");
});

test("sin conexión, la dirección del paquete no se ubica y entra Sin ubicar", async () => {
  const u = await ubicarDireccion("CALLE INVENTADA 999");
  assert.equal(u.elegida, null);
  assert.deepEqual(u.candidatos, []);
  assert.match(avisoSinUbicar(u, true), /^Agregado sin ubicar/);
});

test("el pedido Sin ubicar queda guardado, por resolver, y su bulto se cuenta una sola vez", async () => {
  const pedido = await almacen.guardarPedido(
    { nombre: "MARIA PRUEBA INVENTADA", telefono: "+56912345678", direccion: "CALLE INVENTADA 999", lat: null, lng: null, notas: null, of: OF, porPagar: false, montoPorPagar: null },
    HOY,
    undefined,
    { origen: "etiqueta" },
  );
  assert.deepEqual(problemasDelPedido(pedido).map((p) => p.tipo), ["sin_ubicar"]);
  assert.equal(lugarPorResolver(pedido), true, "aparece para corregirlo");
  // Lo que hace completarPedidoDeEtiqueta al guardarlo: el bulto de la etiqueta.
  const r = await almacen.aplicarLecturaEtiqueta(HOY, { ...leerCodigoEtiqueta(CODIGO), escaneo: true });
  assert.equal(r?.pedido.id, pedido.id);
  assert.deepEqual(r?.pedido.bultosEscaneados, [1]);
  assert.equal(r?.parada, null, "sin punto no tiene parada");
  // De vuelta en el escáner, la misma caja todavía en la cámara: ya está en el día y no se duplica.
  const otra = await almacen.aplicarLecturaEtiqueta(HOY, { ...leerCodigoEtiqueta(CODIGO), escaneo: true });
  assert.deepEqual(otra?.pedido.bultosEscaneados, [1]);
  assert.equal((await almacen.leerPedidos(HOY)).length, 1);
});
