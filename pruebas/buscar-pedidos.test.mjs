// El buscador del día por OF o dirección (dueño, 2026-12-01): reemplaza la lista de los
// paquetes sin escanear. Puro (src/lib/encomiendas/buscar-pedidos.ts); calles reales con
// números inventados.
import test from "node:test";
import assert from "node:assert/strict";

const { buscarPedidos, esBusquedaDeOf, MIN_CARACTERES_BUSQUEDA } = await import("@/lib/encomiendas/buscar-pedidos");

const p = (id, of, direccion, resultado = "pendiente") => ({ id, of, direccion, resultado });
const PEDIDOS = [
  p("a", "300000402", "Pasaje Uno 1460"),
  p("b", "300001402", "Avenida Santa María 2024", "entregado"),
  p("c", "300000351", "Linderos 2480"),
  p("d", null, "GPG2+2RW ARICA"),
  p("e", "300000777", "Calle Ñuble 402"),
];
const ids = (texto) => buscarPedidos(PEDIDOS, texto).map((e) => e.pedido.id);

test("OF: por sus últimos dígitos, también las ya entregadas", () => {
  assert.deepEqual(ids("402"), ["a", "b", "e"], "las dos OF y, después, la casa con ese número");
  assert.deepEqual(buscarPedidos(PEDIDOS, "402").map((e) => e.por), ["of", "of", "direccion"]);
  assert.deepEqual(ids("000 402"), ["a"], "los espacios no cuentan");
});

test("dirección: cada palabra, sin tildes ni mayúsculas", () => {
  assert.deepEqual(ids("santa maria"), ["b"]);
  assert.deepEqual(ids("ñuble"), ["e"]);
  assert.deepEqual(ids("linderos 2480"), ["c"]);
  assert.deepEqual(ids("linderos 9999"), [], "todas las palabras");
  assert.deepEqual(ids("gpg2+2rw"), ["d"], "un Plus Code");
});

test("con menos de 3 caracteres no se busca", () => {
  assert.equal(MIN_CARACTERES_BUSQUEDA, 3);
  assert.deepEqual(ids("40"), []);
  assert.deepEqual(ids("  li "), []);
});

test("solo dígitos es una OF; con letras, una dirección", () => {
  assert.equal(esBusquedaDeOf("300 000 402"), true);
  assert.equal(esBusquedaDeOf("402"), true);
  assert.equal(esBusquedaDeOf("linderos 2480"), false);
  assert.equal(esBusquedaDeOf("GPG2+2RW"), false);
  assert.equal(esBusquedaDeOf("  "), false);
});
