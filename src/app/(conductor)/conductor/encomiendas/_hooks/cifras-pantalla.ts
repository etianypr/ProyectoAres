// Las cifras que muestra la pantalla del conductor: qué quedó fuera de la ruta y
// cómo va la ruta del día (sale de pantalla.tsx, spec 002 T035). Puro.

import type { Pedido } from "@/lib/encomiendas/local/almacen";
import type { Parada } from "./use-dia-trabajo";

type CifrasPantalla = {
  /** Pendientes que no están en la ruta. */
  sinRutear: Pedido[];
  /** Cuántos de ellos no tienen punto en el mapa. */
  sinUbicar: number;
  entregadas: number;
  /** Las de la ruta dejadas con «Dejar como pendiente» que siguen sin cerrar (el ↻ del carril). */
  postergadas: number;
  noEntregadas: number;
  /** Entregadas sobre el total de paradas, redondeado. */
  porcentaje: number;
};

export function cifrasPantalla(paradas: Parada[], pedidos: Pedido[]): CifrasPantalla {
  const enRuta = new Set(paradas.map((p) => p.pedido.id));
  const sinRutear = pedidos.filter((p) => p.resultado === "pendiente" && !enRuta.has(p.id));
  const entregadas = paradas.filter((p) => p.pedido.resultado === "entregado").length;
  return {
    sinRutear,
    sinUbicar: sinRutear.filter((p) => p.lat == null || p.lng == null).length,
    entregadas,
    postergadas: paradas.filter((p) => p.pedido.resultado === "pendiente" && p.pedido.postergado).length,
    noEntregadas: paradas.filter((p) => p.pedido.resultado === "no_entregado").length,
    porcentaje: paradas.length > 0 ? Math.round((entregadas / paradas.length) * 100) : 0,
  };
}

/** Cómo terminó el día, para la cabecera de «Ruta completada» (spec 027): todos los pedidos
 *  del día y no solo los de la ruta, igual que la pantalla de cierre (spec 007), salvo los
 *  pendientes `fuera` de la ruta, que todavía se pueden sumar (spec 033, llega-tarde): no son
 *  «no entregados» mientras tanto, igual que en la lista de abajo (contenido-hoja.tsx). */
export function cierreDelDia(pedidos: Pedido[], fuera: Pedido[] = []): { entregadas: number; noEntregadas: number } {
  const entregadas = pedidos.filter((p) => p.resultado === "entregado").length;
  const idsFuera = new Set(fuera.map((p) => p.id));
  return { entregadas, noEntregadas: pedidos.filter((p) => p.resultado !== "entregado" && !idsFuera.has(p.id)).length };
}
