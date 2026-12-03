// La lectura de las etiquetas de hoy, congelada (dueño, 2026-12-01: «no toques los formatos
// actuales»). Lo que se sume al escáner (orden por posición, recorte de la etiqueta, votos) pasa
// por delante o por detrás de `leerEtiqueta`: con cada texto de pruebas/fixtures/lectura/ tiene que
// seguir dando exactamente lo mismo. Datos inventados.
//
// Regenerar (solo si el dueño cambia un formato a propósito):
//   $env:ARES_DORADO_GENERAR="1"; node --test --import ./pruebas/registrar.mjs pruebas/etiqueta-dorada.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const { leerEtiqueta } = await import("@/lib/encomiendas/lectura/etiqueta");

const CARPETA = new URL("./fixtures/lectura/", import.meta.url);
const DORADO = new URL("./fixtures/lectura/etiquetas-dorado.json", import.meta.url);
const textos = readdirSync(CARPETA)
  .filter((n) => n.startsWith("etiqueta") && n.endsWith(".txt"))
  .sort()
  .map((n) => [n, readFileSync(new URL(n, CARPETA), "utf8")]);

const leidas = Object.fromEntries(textos.map(([n, t]) => [n, leerEtiqueta(t)]));

if (process.env.ARES_DORADO_GENERAR) {
  writeFileSync(DORADO, `${JSON.stringify(leidas, null, 2)}\n`);
  test("dorado regenerado", () => assert.ok(true));
} else {
  const dorado = JSON.parse(readFileSync(DORADO, "utf8"));
  test("cada etiqueta de las pruebas se lee igual que antes", () => {
    assert.deepEqual(Object.keys(leidas), Object.keys(dorado), "cambió la lista de etiquetas");
    for (const [n, leida] of Object.entries(leidas)) assert.deepEqual(leida, dorado[n], n);
  });
}
