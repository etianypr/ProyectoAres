// Al cerrar una parada (dueño, 2026-12-02: «una animación tanto para entregado, pendiente y
// descartado junto con un sonido, para entregarle dopamina al conductor»): suena
// (lib/comun/sonidos-parada.ts) y el sello lo anima (_componentes/sello-resultado.tsx). Lo llama
// use-acciones-parada.ts cuando el cierre quedó guardado, desde ARES o desde la burbuja.

import { sonarCierre, type CierreParada } from "@/lib/comun/sonidos-parada";

export type { CierreParada };

type Oyente = (cierre: CierreParada) => void;

const oyentes = new Set<Oyente>();

export function celebrarCierre(cierre: CierreParada): void {
  sonarCierre(cierre);
  for (const oyente of oyentes) oyente(cierre);
}

/** El sello se anota mientras está montado; devuelve cómo borrarse. */
export function alCelebrar(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}
