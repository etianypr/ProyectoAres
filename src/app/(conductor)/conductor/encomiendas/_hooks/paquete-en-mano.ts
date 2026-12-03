// Regla 4 del formulario de un pedido (use-pedido-form.ts): el paquete que está en la mano —la
// etiqueta que no estaba en el día, o la OF que se buscó y no estaba— no se queda sin guardar
// porque ningún mapa conoce su dirección o porque no hay conexión (dueño, 2026-12-02: «si no se
// ubicaba la dirección no se podía guardar»). Entra Sin ubicar, con su bulto y su foto, y se
// corrige en «Pedidos fuera de la ruta». Si hay lugares para elegir, se elige (regla 2). Puro.

import { ofValida } from "@/lib/encomiendas/paquete";

/** ¿El pedido nuevo es el del paquete con que se abrió el formulario? Los siguientes de la
 *  tanda no (ya no traen la etiqueta), ni uno al que se le cambió la OF buscada, ni corregir. */
export function esPaqueteEnMano(f: { editando: boolean; conEtiqueta: boolean; ofInicial?: string | null; of: string | null }): boolean {
  if (f.editando) return false;
  if (f.conEtiqueta) return true;
  const buscada = ofValida(f.ofInicial ?? "");
  return buscada != null && f.of === buscada;
}

const SIN_UBICAR = "Agregado sin ubicar";

/** Sin ningún lugar en el mapa, el paquete en la mano se guarda Sin ubicar: lo que se le dice al
 *  conductor, corto (dueño, 2026-12-02: «mucho texto»). null: no se guarda así (hay lugares para
 *  elegir, o no es un paquete en la mano). Corregir uno que ya estaba Sin ubicar tampoco se traba
 *  (revisión 2026-12-02: no se podía cambiar ni el nombre): queda igual, «Sigue sin ubicar». */
export function avisoSinUbicar(
  u: { candidatos: readonly unknown[]; sinRespuesta?: boolean },
  enMano: boolean,
  yaSinUbicar = false,
): string | null {
  if ((!enMano && !yaSinUbicar) || u.candidatos.length > 0) return null;
  return `${enMano ? SIN_UBICAR : "Sigue sin ubicar"}: ${u.sinRespuesta ? "Sin conexión" : "No aparece en el mapa"}`;
}

/** Lo que dice el escáner al volver de «Agregar como pedido»: si quedó Sin ubicar, eso; si no,
 *  «Pedido agregado» (los avisos del teléfono no van: eran mucho texto, dueño 2026-12-02). */
export function avisoAlEscaner(aviso: string | null | undefined): string {
  return aviso?.startsWith(SIN_UBICAR) ? aviso : "Pedido agregado";
}
