// La línea por calles de una ruta ya ordenada (spec 031). Primero se dibuja con la
// red de calles propia, en el teléfono: sin señal, sin cupo, sin mandar los puntos
// de las paradas a nadie y sabiendo hacia dónde queda apuntando el auto en cada una.
// Si la red no está cargada, un punto queda lejos de toda calle o un tramo no tiene
// camino, la dibuja OpenRouteService, como antes. Las dos devuelven lo mismo
// (`RutaCalles`): la pantalla y la ruta guardada no se enteran de quién la dibujó.
//
// Si la casa está en un condominio, la parada se entrega en la calle pública, justo
// en la entrada (red/entrada.ts): la línea llega hasta ahí y Google Maps navega al
// mismo punto (`destinoParaNavegar`). Por eso cada parada viaja con la dirección
// de su pedido (`PuntoDeEntrega`): entrada.ts mira si dice que es un condominio.
import type { Coordenada, Trazado } from "./coordenada";
import { obtenerRutaCalles, type RutaCalles, type TramoDeRuta } from "./ors/direcciones";
import { cargarRed, redCargada } from "./red/grafo";
import { entregaEn, type PuntoDeEntrega } from "./red/entrada";
import { pegarALaRed } from "./red/pegar";
import { trazarPorLaRed } from "./red/trazado-propio";
import { contarVueltasEnU } from "./trazado";

/** Quién dibujó el último trazado (para Diagnóstico). */
type OrigenDelTrazado = "red" | "ors" | null;
let ultimoOrigen: OrigenDelTrazado = null;
export const origenDelUltimoTrazado = (): OrigenDelTrazado => ultimoOrigen;
/** Cuántas vueltas en U tiene el último trazado (dueño, 2026-11-25: «mucho giro en U»). */
let ultimasVueltas = 0;
export const vueltasDelUltimoTrazado = (): number => ultimasVueltas;

/** El trazado por la red propia, o null si no se puede (red sin cargar, un punto
 *  sin calle cerca o un tramo sin camino). `costo`: ver trazarPorLaRed. */
export async function rutaPorLaRed(
  puntosOrdenados: PuntoDeEntrega[],
  costo?: (metros: number, segundos: number) => number,
): Promise<RutaCalles | null> {
  if (puntosOrdenados.length < 2) return null;
  const red = await cargarRed();
  if (!red) return null;
  const lugares = [];
  const ultimo = puntosOrdenados.length - 1;
  for (const [k, p] of puntosOrdenados.entries()) {
    // La partida y la llegada no son entregas: quedan en la calle más cercana. Cada
    // parada va donde se entrega (entregaEn): en un condominio, en su entrada.
    const pegado = k === 0 || k === ultimo ? pegarALaRed(red, p) : entregaEn(red, p);
    if (!pegado) return null;
    lugares.push({ arista: pegado.arista, fraccion: pegado.fraccion });
  }
  const propios = trazarPorLaRed(red, lugares, costo);
  if (!propios) return null;

  // La misma forma que arma obtenerRutaCalles: una sola línea y, por tramo, dónde
  // empieza y termina en ella.
  const trazado: Trazado = [];
  const tramos: TramoDeRuta[] = [];
  let distanciaM = 0;
  let duracionS = 0;
  for (const t of propios) {
    const inicio = Math.max(0, trazado.length - 1);
    trazado.push(...(trazado.length === 0 ? t.linea : t.linea.slice(1)));
    tramos.push({ desde: inicio, hasta: trazado.length - 1, metros: Math.round(t.metros), segundos: Math.round(t.segundos) });
    distanciaM += t.metros;
    duracionS += t.segundos;
  }
  return { trazado, distanciaM: Math.round(distanciaM), duracionS: Math.round(duracionS), tramos };
}

/** Adónde llevan «Navegar» (Google Maps) y la guía de ARES para entregar una
 *  parada: a la entrada de su condominio si está en uno (dueño, 2026-11-12:
 *  «siempre se entra por la entrada del condominio»); a la calle de su dirección si
 *  la más cercana a la casa es otra (terreno 2026-12-03: Google llegaba por esa
 *  otra); si no, a su punto. No espera la red de calles: si todavía no está cargada,
 *  también a su punto. Devuelve solo lat y lng, para que la dirección no salga del
 *  teléfono. */
export function destinoParaNavegar(punto: PuntoDeEntrega): Coordenada {
  const red = redCargada();
  return (red && entregaEn(red, punto)?.destino) || { lat: punto.lat, lng: punto.lng };
}

/** El trazado por calles de la ruta ya ordenada: la red propia y, si no se puede,
 *  ORS. null si ninguno pudo (el llamador conserva el trazado anterior). */
export async function rutaPorCalles(
  puntosOrdenados: PuntoDeEntrega[],
  costo?: (metros: number, segundos: number) => number,
): Promise<RutaCalles | null> {
  const propia = await rutaPorLaRed(puntosOrdenados, costo).catch(() => null);
  if (propia) {
    ultimoOrigen = "red";
    ultimasVueltas = contarVueltasEnU(propia.trazado);
    return propia;
  }
  // A ORS van solo los puntos: la dirección de un pedido no sale del teléfono.
  const deOrs = await obtenerRutaCalles(puntosOrdenados.map(({ lat, lng }) => ({ lat, lng })));
  ultimoOrigen = deOrs ? "ors" : null;
  ultimasVueltas = deOrs ? contarVueltasEnU(deOrs.trazado) : 0;
  return deOrs;
}
