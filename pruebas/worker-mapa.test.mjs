// El worker del mapa leído de la copia (lib/geo/worker-mapa.ts; ensayo en el V2430,
// 2026-12-03): sin conexión, el `Worker` que crea MapLibre no pasa por el service worker
// y no arrancaba. El fetch se reemplaza por uno falso: nada sale a la red.
import test from "node:test";
import assert from "node:assert/strict";
import { prepararWorkerMapa, urlWorkerMapa } from "@/lib/geo/worker-mapa";
import { URL_WORKER } from "@/lib/geo/estilo-mapa";

const fetchOriginal = globalThis.fetch;
test.after(() => {
  globalThis.fetch = fetchOriginal;
});

test("sin poder leerlo usa la dirección de public/ y lo vuelve a intentar; leído, un blob que no se vuelve a pedir", async () => {
  let pedidos = 0;
  globalThis.fetch = async () => {
    pedidos++;
    throw new TypeError("Failed to fetch");
  };
  assert.equal(await prepararWorkerMapa(), URL_WORKER, "una falla no rompe el mapa: queda la de siempre");
  assert.equal(urlWorkerMapa(), URL_WORKER);

  globalThis.fetch = async (url) => {
    pedidos++;
    assert.equal(url, URL_WORKER);
    return new Response("self.onmessage = () => {};", { status: 200 });
  };
  const blob = await prepararWorkerMapa();
  assert.match(blob, /^blob:/, "tras la falla se vuelve a pedir");
  assert.equal(urlWorkerMapa(), blob);
  assert.equal(await prepararWorkerMapa(), blob);
  assert.equal(pedidos, 2, "leído una vez, no se vuelve a pedir");
});
