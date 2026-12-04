// Enfocar el recuadro mientras a la etiqueta abierta le falte el nombre o el teléfono (revisión del
// 2026-12-04, «haz todos los arreglos»). Con la caja abierta, el código y la letra grande se leen aunque
// estén borrosos, y el reenfoque de la APK (que corre solo cuando no se lee nada) no corría nunca: la
// letra chica quedaba en manos del autoenfoque continuo. Aparte de use-escaner-vivo.ts (A7).

import { resultadoVotos } from "@/lib/encomiendas/lectura/etiqueta/votos";
import { enfocarEscanerVivo, type ZonaViva } from "@/lib/nativo/escaner-vivo";
import type { EnCurso } from "./estado-escaner-vivo";

/** A lo más un enfoque cada esto: cada uno barre el lente y deja la imagen borrosa un momento (el
 *  reenfoque periódico ya desenfocaba la etiqueta, EscanerVivoPlugin.java). */
const CADA_MS = 4000;
/** Recién abierta, el continuo tiene un momento para enfocar solo. */
const ESPERA_MS = 1500;

/** Pide un enfoque en el recuadro (`zona`) si hace falta, y devuelve cuándo se pidió el último. */
export function enfocarSiFalta(e: EnCurso | null, real: number, ultimo: number, zona?: () => ZonaViva | null): number {
  if (!e || !(e.r || e.fuera) || e.leida || real - e.inicio < ESPERA_MS || real - ultimo < CADA_MS) return ultimo;
  const l = e.votos ? resultadoVotos(e.votos).lectura : null;
  const falta = !l || (l.dudosos.includes("telefono") && !e.telefonoAMano) || (l.dudosos.includes("destinatario") && !e.nombreAMano);
  if (!falta) return ultimo;
  enfocarEscanerVivo(zona?.() ?? null);
  return real;
}
