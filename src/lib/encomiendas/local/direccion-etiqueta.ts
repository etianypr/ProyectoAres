"use client";

// La etiqueta dice otra dirección que la guía y el conductor eligió la de la
// etiqueta (spec 005, T022): se guarda y se ubica de nuevo. Si queda en duda
// pero con opciones, entra con la primera y ⚠, como al leer la guía (spec 022).
// Lo usan el escáner y la oferta guardada en el pedido (spec 049: no es ⚠).

import { lugarProvisorio } from "@/lib/encomiendas/problemas";
import { elegirConLaRuta, ubicarDireccion } from "@/lib/geo/geocoding";
import { cambiarDireccion, leerPedidos, ubicarConDuda, type Pedido } from "./almacen";

export async function usarDireccionDeEtiqueta(
  pedido: Pick<Pedido, "id" | "fecha">,
  direccion: string,
): Promise<"ubicada" | "en_duda" | "sin_ubicar"> {
  // Una calle repetida se queda con el lugar de la zona del día, como al cargar la guía (spec 035):
  // desde la 049 toda calle repetida pregunta, y sin la zona la de la etiqueta quedaba siempre ⚠.
  const delDia = (await leerPedidos(pedido.fecha)).filter((p) => p.id !== pedido.id);
  const puntosDelDia = delDia.flatMap((p) => (p.lat != null && p.lng != null ? [{ lat: p.lat, lng: p.lng }] : []));
  const r = elegirConLaRuta(await ubicarDireccion(direccion), puntosDelDia);
  const provisorio = r.elegida ? null : lugarProvisorio(r);
  await cambiarDireccion(pedido.id, direccion, r.elegida ?? provisorio?.punto ?? null);
  if (provisorio) await ubicarConDuda([{ id: pedido.id, ...provisorio }]);
  return r.elegida ? "ubicada" : provisorio ? "en_duda" : "sin_ubicar";
}
