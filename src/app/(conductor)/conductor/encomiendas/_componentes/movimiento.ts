// Las animaciones de la app del conductor (spec 050, dueño 2026-12-01). Las curvas y duraciones
// están en globals.css (`--animate-*`); aquí, lo que se arma en línea. Con «reducir movimiento»
// se vuelven instantáneas (globals.css) y con la cámara encendida no corren (tema-dashund.css).

import type { CSSProperties } from "react";

/** Una fila o tarjeta que llega en cascada. */
export const CASCADA = "animate-cascada";

/** El retraso de la fila `i` en una cascada: 50 ms cada una y tope en la séptima, para que el
 *  grupo se lea como un solo golpe (≤ 0,5 s; regla de motion-studio). */
export function retrasoCascada(i: number): CSSProperties {
  return { animationDelay: `${Math.min(i, 6) * 50}ms` };
}
