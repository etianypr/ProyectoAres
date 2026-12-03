// Las alturas de la hoja sobre el mapa (spec 050). Puro: lo usan hoja.tsx y ventana-hoja.tsx, y
// lo prueban las pruebas. Dueño, 2026-11-30: «hay muchas pantallas que no tiene sentido que
// tengan 3 niveles; lo ideal es que esté como antes, y el cambio es que exista el 3er nivel
// cuando antes hacíamos una pantalla completa». Así:
//   · cerrada («baja»): lo que la cabecera necesita —el paso o la parada con su foto, la OF, el
//     pago y sus botones—, medido. La app abre en esta;
//   · abierta («media»): el 78 % de la pantalla, como antes del rediseño;
//   · alta: lo que antes era pantalla completa (Editar pedido, Nuevo pedido, Cargar guía, Cerrar
//     día), dejando ver 68 px de mapa arriba. Se mide con el alto visible: el diseño es de 844 px
//     y en el V2430 se ven unos 775.

/** Mientras no se ha medido la cabecera. */
export const ALTO_BAJA = 184;
/** La abierta, en fracción de la pantalla (antes del rediseño, `ALTURA_VH = 78`). */
export const FRACCION_ABIERTA = 0.78;
/** Lo que se ve de mapa arriba con la hoja alta. */
export const MAPA_SOBRE_ALTA = 68;

export type NivelHoja = "baja" | "media" | "alta";

/** Las tres alturas para un alto visible dado y el alto medido de la cabecera (la cerrada). */
export function alturasHoja(altoVentana: number, altoCabecera: number = ALTO_BAJA): Record<NivelHoja, number> {
  const alta = Math.max(altoVentana - MAPA_SOBRE_ALTA, altoCabecera);
  // La abierta nunca por debajo de la cerrada: con una cabecera alta, las dos se juntan.
  const media = Math.min(Math.max(Math.round(altoVentana * FRACCION_ABIERTA), altoCabecera), alta);
  return { baja: Math.min(altoCabecera, media), media, alta };
}

/** Las dos alturas que valen: cerrada y abierta; con una vista encima (lo que antes era pantalla
 *  completa), cerrada y alta. Bajada, se ve la cabecera del formulario (P2/M3: el número de la
 *  parada, la dirección y la X), con el mapa arriba. */
export function nivelesDe(conVista: boolean): [NivelHoja, NivelHoja] {
  return conVista ? ["baja", "alta"] : ["baja", "media"];
}

/** El nivel más cercano a un alto visible, entre los que valen. */
export function nivelMasCercano(visible: number, alturas: Record<NivelHoja, number>, niveles: readonly NivelHoja[] = ["baja", "media", "alta"]): NivelHoja {
  return niveles.reduce((mejor, n) => (Math.abs(alturas[n] - visible) < Math.abs(alturas[mejor] - visible) ? n : mejor));
}

/** Lo que hay que arrastrar para pasar a la otra altura, aunque no se llegue a la mitad. */
export const ARRASTRE_MINIMO = 40;

/** Dónde se asienta la hoja al soltarla: más de 40 px hacia abajo la cierra y hacia arriba la
 *  abre; un arrastre corto vuelve a donde estaba. `dy` es lo que bajó el dedo (positivo hacia
 *  abajo); `niveles`, los dos que valen (`nivelesDe`). */
export function nivelAlSoltar(desde: NivelHoja, dy: number, niveles: readonly [NivelHoja, NivelHoja]): NivelHoja {
  if (Math.abs(dy) <= ARRASTRE_MINIMO) return niveles.includes(desde) ? desde : niveles[0];
  return dy > 0 ? niveles[0] : niveles[1];
}

/** Lo que queda de la hoja bajo el borde de la pantalla en un nivel: la hoja mide siempre la
 *  alta y baja con translateY, así que su contenido lleva este relleno al final o lo último no
 *  se alcanza (recorrido del 01-12: el botón de «Recalcular ruta», con la hoja abierta). */
export function ocultoBajoElBorde(alturas: Record<NivelHoja, number>, nivel: NivelHoja): number {
  return alturas.alta - alturas[nivel];
}

/** El tirador con un toque alterna entre las dos alturas que valen. */
export function nivelAlTocar(nivel: NivelHoja, niveles: readonly [NivelHoja, NivelHoja]): NivelHoja {
  return nivel === niveles[1] ? niveles[0] : niveles[1];
}
