// Los sonidos del escáner en vivo (spec 028). El dueño eligió «Marimba»
// (2026-11-08, https://claude.ai/artifact/UUubHvpkZGVhv1PmJKkPAb): un tic por
// cada dato que queda firme, cada uno más agudo (do6 · mi6 · sol6), el de pedido
// leído que llega a la octava (do7), y dos notas que bajan cuando la cámara se
// pausa porque hay algo que decidir (otra dirección, fuera de la guía; no son ⚠,
// spec 049). Sin racha: la descartó el dueño.
//
// Se arman con el motor de marimba.ts (Web Audio, sin archivos ni red). Si el
// navegador no tiene audio, no suena nada y el escáner sigue igual.

import { audio, nota, NOTAS } from "./marimba";

export { NOTAS };

/** La nota de cada tic, de grave a agudo: siempre suben. */
const NOTAS_TIC = [NOTAS.do6, NOTAS.mi6, NOTAS.sol6] as const;

/** Prepara el audio. Conviene llamarlo al abrir el escáner (lo abre un toque). */
export function prepararSonidos(): void {
  audio();
}

/** El tic del dato número `n` (0, 1 o 2) que quedó firme. */
export function sonarTic(n: number): void {
  const c = audio();
  if (!c) return;
  nota(c, c.currentTime + 0.01, NOTAS_TIC[Math.max(0, Math.min(2, n))]);
}

/** Pedido leído: do–mi–sol rápido y llega al do de arriba. */
export function sonarLeida(): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  [NOTAS.do6, NOTAS.mi6, NOTAS.sol6].forEach((f, i) => nota(c, t + i * 0.055, f, 0.16, 0.26));
  nota(c, t + 0.17, NOTAS.do7, 0.55, 0.34);
  nota(c, t + 0.17, NOTAS.sol6, 0.45, 0.16);
}

/** La cámara se pausó porque hay algo que decidir: dos notas que bajan. */
export function sonarPausa(): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  nota(c, t, NOTAS.sol5, 0.22, 0.24);
  nota(c, t + 0.16, NOTAS.re5, 0.3, 0.22);
}
