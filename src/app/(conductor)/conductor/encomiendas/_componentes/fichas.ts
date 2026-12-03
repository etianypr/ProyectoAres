// Las fichas de estado de la app del conductor (spec 050, diseño del dueño, 2026-11-30).
// Lo que pide atención o dice un resultado va en color sólido, con texto
// blanco y una sombra del mismo tono; lo neutro (un estado sin acción, «Sin visitar»)
// va solo con contorno. Ningún estado depende solo del color: cada ficha lleva texto.

const FICHA = "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold";

/** Marca: un ⚠ por resolver, un contador («⚠ 1 de 3»). */
export const FICHA_SOLIDA = `${FICHA} bg-brand text-brand-foreground shadow-[0_3px_8px_var(--sombra-marca)]`;

/** Entregado, coincide, leída. */
export const FICHA_SOLIDA_OK = `${FICHA} bg-ok text-white shadow-[0_3px_8px_var(--sombra-ok)]`;

/** No entregado. */
export const FICHA_SOLIDA_PELIGRO = `${FICHA} bg-danger text-white shadow-[0_3px_8px_var(--sombra-peligro)]`;

/** Neutro, sin relleno. */
export const FICHA_CONTORNO = `${FICHA} text-muted shadow-[inset_0_0_0_1.5px_var(--border-strong)]`;

// Las suaves (`chip-*` del diseño): solo en las filas de una lista larga, donde muchas
// sólidas juntas gritan (la ruta propuesta, O3; la carga del vehículo, sección 3).

/** El horario pedido de una parada. */
export const FICHA_MARCA = `${FICHA} bg-brand-soft text-brand`;

/** Confirmó, leída. */
export const FICHA_OK = `${FICHA} bg-ok-bg text-ok`;

/** Algo que mirar, sin urgencia. */
export const FICHA_AVISO = `${FICHA} bg-warn-bg text-warn`;

/** Sin estado todavía («por llamar»). */
export const FICHA_GRIS = `${FICHA} bg-surface text-muted`;
