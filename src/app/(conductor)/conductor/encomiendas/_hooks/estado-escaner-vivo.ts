// El estado del escáner en vivo y la etiqueta en curso (sale de use-escaner-vivo.ts al pasar
// las 400 líneas, revisión 2026-12-01).

import { anotarTiempo } from "@/lib/comun/cronometro";
import type { EtiquetaEnCurso } from "@/lib/encomiendas/lectura/etiqueta/sesion-viva";
import type { ResultadoVotos } from "@/lib/encomiendas/lectura/etiqueta/votos";
import type { ResultadoEscaneo } from "@/lib/encomiendas/local/almacen";
import type { Foto } from "./guardar-etiqueta-viva";

export type EstadoVivo =
  | { tipo: "prendiendo" }
  | { tipo: "sinCamara"; motivo: string }
  | { tipo: "buscando" }
  // conDato: quedó algún dato firme; escrita: la OF se escribió a mano (spec 033:
  // sin dato firme no dice «Leída»).
  // telefonoAMano, nombreAMano: corregidos con ✎; se ve el del pedido, no lo que se va leyendo.
  | { tipo: "etiqueta"; r: ResultadoEscaneo; votos: ResultadoVotos | null; leida: boolean; conDato: boolean; escrita: boolean; telefonoAMano: boolean; nombreAMano: boolean }
  | { tipo: "noEsta"; of: string; votos: ResultadoVotos | null; leida: boolean }
  | { tipo: "otraDireccion"; r: ResultadoEscaneo; direccion: string; votos: ResultadoVotos | null };

/** Lo que se corrige a mano con ✎ en el escáner (el teléfono, dueño 2026-11-26; el nombre, 2026-12-03). */
export type DatoAMano = "telefono" | "nombre";

export type EnCurso = EtiquetaEnCurso & {
  r: ResultadoEscaneo | null;
  inicio: number;
  /** Cuántos tics ya sonaron (datos firmes). */
  tics: number;
  conDato?: boolean;
  escrita?: boolean;
  /** La mayor pausa entre dos cuadros con esta etiqueta en cámara; -1 ya anotada. */
  mayorHueco: number;
  /** El último guardado: cerrada a medias y después completa, se guardan en orden. */
  guardado?: Promise<unknown>;
  /** Su OF no está en el día: se lee igual y lo leído espera a «Agregar como pedido». */
  fuera?: boolean;
  foto?: Foto;
  /** La foto del paquete pedida al abrir la caja (dueño, 2026-12-03), mientras se guarda, y cuántas
   *  veces se pidió (el cuadro que la trae puede no ser de esta etiqueta). */
  fotoAlAbrir?: Promise<void>;
  intentosFoto?: number;
  /** El teléfono o el nombre se corrigieron con ✎: lo que se lea después no los pisa. */
  telefonoAMano?: boolean;
  nombreAMano?: boolean;
};

/** La pausa más larga entre cuadros mientras la etiqueta estuvo en cámara, una vez. */
export function anotarHueco(e: EnCurso | null) {
  if (!e || e.mayorHueco <= 0) return;
  anotarTiempo("vivo.hueco", e.mayorHueco);
  e.mayorHueco = -1;
}
