// Escanear desde la parada (spec 033, escanear-parada): el escáner sabe qué paquete
// se espera y, si el leído es de otra parada, lo dice en vez de darlo por bueno.
// Puro: lo dibuja _componentes/aviso-otra-parada.tsx.

import type { ResultadoEscaneo } from "@/lib/encomiendas/local/almacen";

/** La parada desde la que se abrió el escáner. */
export type PaqueteEsperado = { pedidoId: string; secuencia: number; of: string | null };

/** La ficha del escáner abierto desde la parada, junto a «Escanear etiqueta» (spec 050, C11):
 *  «Parada 4». La OF que se lee va abajo, con la del paquete. */
export function fichaEsperado(e: PaqueteEsperado): string {
  return `Parada ${e.secuencia}`;
}

/** Qué decir si el paquete leído no es el de la parada; null si es el mismo. */
export function textoOtraParada(e: PaqueteEsperado | null, r: Pick<ResultadoEscaneo, "pedido" | "parada">): string | null {
  if (!e || r.pedido.id === e.pedidoId) return null;
  return r.parada ? `Este paquete corresponde a la parada ${r.parada.n}, no a esta.` : "Este paquete no está en la ruta ni corresponde a esta parada.";
}
