// «Listo» sin conexión se destraba solo (dueño, 2026-12-01): al volver la conexión los «Sin
// ubicar» se vuelven a ubicar de fondo con ubicarCarga({ soloSiSigue }). Lo que el conductor
// resolvió a mano mientras tanto no se pisa. Calles reales con números inventados; el
// buscador es un doble (sin red ni cuota).
import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";

const { ubicarCarga } = await import("@/lib/encomiendas/local/ubicar-carga");
const { guardarPedido, leerPedidos } = await import("@/lib/encomiendas/local/almacen");

const HOY = "2026-12-01";
const sinPunto = (direccion) => ({ nombre: "", telefono: "", direccion, lat: null, lng: null, notas: null });
const puerta = (direccion, lat) => ({ id: direccion, direccion, detalle: null, lat, lng: -70.29, soloCalle: false, confianza: "exacta", coincideNumero: true, fuente: "google" });
const ubicada = (direccion, lat) => ({ tipo: "exacta", candidatos: [puerta(direccion, lat)], elegida: puerta(direccion, lat), advertencia: null });

test("el reintento de fondo no pisa la dirección que el conductor resolvió mientras se buscaba", async () => {
  const a = await guardarPedido(sinPunto("Linderos 2480"), HOY);
  const b = await guardarPedido(sinPunto("Pasaje Uno 1460"), HOY);
  const ubicar = async (direccion) => {
    // Mientras se busca la primera, el conductor la corrige a mano en «Listo».
    if (direccion === "Linderos 2480") await guardarPedido({ ...sinPunto("Linderos 2490"), lat: -18.4, lng: -70.3 }, HOY, a.id);
    return ubicada(direccion, -18.5);
  };
  const r = await ubicarCarga([a, b].map(({ id, direccion }) => ({ id, direccion })), { ubicar, enLinea: () => true, soloSiSigue: true });
  assert.equal(r.sinSenal, false);
  const pedidos = new Map((await leerPedidos(HOY)).map((p) => [p.id, p]));
  assert.deepEqual([pedidos.get(a.id).direccion, pedidos.get(a.id).lat], ["Linderos 2490", -18.4], "lo resuelto a mano se queda");
  assert.equal(pedidos.get(b.id).lat, -18.5, "la que seguía sin punto se ubica");
});

test("«Detener ubicación»: lo que no se alcanzó a preguntar queda marcado para reintentarlo solo", async () => {
  const a = await guardarPedido(sinPunto("Avenida Santa María 2024"), HOY);
  const b = await guardarPedido(sinPunto("Calle Ñuble 402"), HOY);
  const c = await guardarPedido(sinPunto("Linderos 1300"), HOY);
  const control = new AbortController();
  // El conductor toca «Detener ubicación» mientras se busca la primera.
  const ubicar = async (direccion) => {
    if (direccion === "Avenida Santa María 2024") control.abort();
    return ubicada(direccion, -18.5);
  };
  const r = await ubicarCarga([a, b, c].map(({ id, direccion }) => ({ id, direccion })), { ubicar, enLinea: () => true, senal: control.signal });
  assert.equal(r.cortado, true);
  assert.deepEqual(r.sinIntentar, [a.id, b.id, c.id].filter((id) => r.sinUbicar.includes(id)));
  assert.ok(r.sinIntentar.length > 0);
});
