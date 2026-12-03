// Qué hay que mirar de una línea leída de la guía antes de crear su pedido (paso 2 de «Cargar
// la guía»). Puro: lo usan lineas-guia.tsx y revision-guia.tsx, y lo prueban las pruebas.
//   · sin OF o sin destino: frena «Crear» (`lineaMala`);
//   · la OF dudosa del barrido de la nómina (dueño, 2026-11-11) y el destino sin ningún número
//     (spec 050, «Destino incompleto»): se confirman con el papel (`lineaPorConfirmar`).

import { ofValida } from "@/lib/encomiendas/paquete";
import type { LineaGuia } from "./guia";

/** Sin OF o sin destino: frena «Crear». */
export const lineaMala = (l: LineaGuia) => !ofValida(l.of) || !l.destino.trim();

/** El destino no trae ningún número (ni de casa ni Plus Code) y no se ha confirmado así. */
export const destinoIncompleto = (l: LineaGuia) => !lineaMala(l) && !/\d/.test(l.destino) && !l.sinNumeroVisto;

/** Se confirma con el papel: la OF dudosa del barrido o el destino incompleto. */
export const lineaPorConfirmar = (l: LineaGuia) => !lineaMala(l) && (Boolean(l.porConfirmar) || destinoIncompleto(l));

/** Hay que mirarla: mala o por confirmar. */
export const lineaConProblema = (l: LineaGuia) => lineaMala(l) || lineaPorConfirmar(l);

/** Qué le pasa a una línea con ⚠, en palabras (la ficha de la lista y de «Siguientes»). */
export function motivoLinea(linea: LineaGuia): string | null {
  if (!lineaMala(linea)) return linea.porConfirmar ? "OF dudosa" : destinoIncompleto(linea) ? "Destino incompleto" : null;
  // Una OF con letras (un 0 leído como O) no es «sin OF»: se leyó mal (spec 033).
  if (/[a-z]/i.test(linea.of)) return "OF mal leída";
  if (linea.destino.trim()) return "Sin OF";
  return linea.of.replace(/\D/g, "") ? "Sin destino" : "Sin OF ni destino";
}

/** Las líneas del barrido de la nómina: su destino es lo que está impreso en el papel, leído en
 *  ≥ 2 cuadros, así que uno sin número no se vuelve a confirmar (dueño, 2026-12-01: «resuelve
 *  los cambios en terreno»). Al ubicarlo queda «⚠ solo la calle» y se resuelve en «Listo». */
export function vistasDeNomina<T extends { destino: string }>(lineas: T[]): (T & { sinNumeroVisto?: true })[] {
  return lineas.map((l) => (l.destino.trim() && !/\d/.test(l.destino) ? { ...l, sinNumeroVisto: true as const } : l));
}

/** «Confirmar» una línea por confirmar: la OF dudosa queda firme y el destino sin número, visto. */
export const confirmacion = (l: LineaGuia): Partial<LineaGuia> => ({
  ...(l.porConfirmar ? { porConfirmar: false } : {}),
  ...(destinoIncompleto(l) ? { sinNumeroVisto: true } : {}),
});
