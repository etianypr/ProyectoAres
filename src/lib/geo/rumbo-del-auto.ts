// Hacia dónde apunta el auto, para la flecha y el giro del mapa, y para la salida de cada
// parada (dueño, 2026-11-29, tras manejar con ARES guiando, spec 047):
//   · «los giros no eran tan precisos: cuando tocaba girar, la aplicación tomaba que el auto
//     estaba girando siendo que todavía no comenzaba a doblar». El rumbo era el de la línea
//     45 m más adelante; ahora manda el rumbo del auto, ajustado a la calle por la que va.
//   · «me pasó muchas veces que tenía que dar una vuelta y tuve que ir derecho (debería
//     considerar la app la posición del auto al terminar una parada)». Se guarda hacia dónde
//     iba el auto al llegar, manejando y no caminando a la puerta.
// Puro.
import { distanciaMetros, type Coordenada, type Trazado } from "./coordenada";
import { giroEntre, rumboAdelante } from "./trazado";

/** Más rápido que esto el auto avanza y el rumbo del GPS dice hacia dónde (~9 km/h). */
export const VELOCIDAD_EN_MOVIMIENTO_MS = 2.5;
/** Sin velocidad informada (iPhone, el GPS simulado), un rumbo más nuevo que esto vale. */
export const MS_RUMBO_EN_MOVIMIENTO = 5_000;
/** El rumbo del GPS y el de la calle difieren en menos que esto: el auto va por la calle, y se
 *  muestra la calle (no tiembla con el GPS). Más: el auto está doblando o tomó otra calle. */
export const GRADOS_SIGUE_LA_CALLE = 35;
/** Manejando, no caminando a la puerta (~11 km/h). */
export const VELOCIDAD_MANEJANDO_MS = 3;
/** El tramo del plan sale al revés del auto si su comienzo difiere más que esto. */
export const GRADOS_SALE_AL_REVES = 90;
/** Más lejos que esto de donde se anotó el rumbo de manejo, el auto ya se movió a otra parte. */
export const METROS_RUMBO_MANEJO_VALE = 100;
/** Cuánto del comienzo del tramo dice hacia dónde sale. */
const METROS_SALIDA = 20;

export type LecturaRumbo = {
  /** El rumbo que guarda use-ubicacion-actual (el último conocido) y cuándo se midió. */
  heading: number | null;
  rumboEn?: number | null;
  tomadaEn?: number;
  velocidad?: number | null;
};

/** El rumbo del GPS si el auto avanza ahora; null detenido o con un rumbo viejo. */
export function rumboEnMovimiento(l: LecturaRumbo | null): number | null {
  if (!l || l.heading == null) return null;
  if (l.velocidad != null && !Number.isNaN(l.velocidad)) return l.velocidad >= VELOCIDAD_EN_MOVIMIENTO_MS ? l.heading : null;
  const edad = (l.tomadaEn ?? 0) - (l.rumboEn ?? l.tomadaEn ?? 0);
  return edad <= MS_RUMBO_EN_MOVIMIENTO ? l.heading : null;
}

/**
 * Hacia dónde mirar (flecha y mapa). `gps`: el rumbo del auto en movimiento (rumboEnMovimiento);
 * `calle`: hacia dónde sigue la línea justo por delante (haciaParada). En movimiento, la calle si
 * el auto va por ella; si no, el auto: gira cuando dobla y no antes, y pasado un giro apunta
 * hacia donde va. Detenido, la calle.
 */
export function rumboParaMostrar(gps: number | null, calle: number | null): number | null {
  if (gps == null) return calle;
  if (calle == null) return gps;
  return giroEntre(gps, calle) <= GRADOS_SIGUE_LA_CALLE ? calle : gps;
}

/** Hacia dónde iba el auto manejando, y dónde: detenido o caminando se conserva. */
export type RumboManejo = { grados: number; lat: number; lng: number; en: number };

/** El rumbo de manejo con esta lectura: solo lo cambia una lectura manejando con rumbo. */
export function anotarRumboDeManejo(
  anterior: RumboManejo | null,
  l: Coordenada & { heading: number | null; velocidad?: number | null; tomadaEn?: number },
): RumboManejo | null {
  if (l.heading == null || l.velocidad == null || Number.isNaN(l.velocidad) || l.velocidad < VELOCIDAD_MANEJANDO_MS) return anterior;
  return { grados: l.heading, lat: l.lat, lng: l.lng, en: l.tomadaEn ?? 0 };
}

/**
 * ¿El tramo del plan sale al revés de hacia donde quedó apuntando el auto? Solo si el rumbo
 * de manejo se anotó cerca de donde está el auto (no se movió a otra parte).
 */
export function saleAlReves(manejo: RumboManejo | null, auto: Coordenada | null, linea: Trazado | null | undefined): boolean {
  if (!manejo || !auto || !linea) return false;
  if (distanciaMetros(manejo, auto) > METROS_RUMBO_MANEJO_VALE) return false;
  const salida = rumboAdelante(linea, METROS_SALIDA);
  return salida != null && giroEntre(salida, manejo.grados) > GRADOS_SALE_AL_REVES;
}
