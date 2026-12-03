// Los sonidos al cerrar una parada (dueño, 2026-12-02: «para entregarle dopamina al conductor y
// no sea una conducción plana»). Los eligió en la maqueta
// (https://claude.ai/artifact/Hbw5CY7hM1uA1PuaEA3LS5), con la misma marimba del escáner:
//   · Pedido entregado: «marimba que sube», cuatro notas y la octava larga arriba.
//   · Dejar como pendiente: «toc-toc», dos golpes iguales y neutros.
//   · Descartar por hoy: «dos notas que bajan», suaves: no suena a error.

import { audio, nota, NOTAS } from "./marimba";

export type CierreParada = "entregado" | "pendiente" | "no_entregado";

export function sonarCierre(cierre: CierreParada): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.02;
  if (cierre === "entregado") {
    [NOTAS.sol5, NOTAS.do6, NOTAS.mi6, NOTAS.sol6].forEach((f, i) => nota(c, t + i * 0.06, f, 0.15, 0.26));
    nota(c, t + 0.25, NOTAS.do7, 0.6, 0.34);
    nota(c, t + 0.25, NOTAS.mi6, 0.5, 0.16);
  } else if (cierre === "pendiente") {
    nota(c, t, NOTAS.sol5, 0.12, 0.26);
    nota(c, t + 0.15, NOTAS.sol5, 0.14, 0.24);
  } else {
    nota(c, t, NOTAS.mi5, 0.2, 0.24);
    nota(c, t + 0.17, NOTAS.do5, 0.32, 0.22);
  }
}
