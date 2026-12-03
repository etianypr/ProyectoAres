// El worker de MapLibre leído de la copia del service worker (ensayo en el V2430,
// 2026-12-03): el `Worker` que crea MapLibre va directo a la red, sin pasar por el
// service worker, así que sin conexión no arrancaba y el mapa no dibujaba ni la
// línea de la ruta. Leído con fetch (que sí pasa por la copia, public/sw.js) y
// entregado como blob, arranca igual sin conexión. Con conexión, ese mismo fetch
// deja la copia al día.
import { URL_WORKER } from "./estilo-mapa";

let pedido: Promise<string> | null = null;
let listo: string | null = null;

/** Prepara la dirección del worker para `setWorkerUrl`: un blob con su código o,
 *  si no se pudo leer, la de public/ (y se vuelve a intentar la próxima vez). */
export function prepararWorkerMapa(): Promise<string> {
  pedido ??= fetch(URL_WORKER)
    .then(async (respuesta) => {
      if (!respuesta.ok) throw new Error(`worker del mapa: ${respuesta.status}`);
      // El tipo explícito: un worker de módulo desde un blob sin tipo no arranca.
      const codigo = new Blob([await respuesta.arrayBuffer()], { type: "text/javascript" });
      listo = URL.createObjectURL(codigo);
      return listo;
    })
    .catch(() => {
      pedido = null;
      return URL_WORKER;
    });
  return pedido;
}

/** La dirección ya preparada, o la de public/ si todavía no. */
export function urlWorkerMapa(): string {
  return listo ?? URL_WORKER;
}
