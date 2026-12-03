// Los botones de la app del conductor, en un solo lugar (spec 041). El principal
// estaba copiado en cinco archivos con diferencias (con y sin sombra, con y sin
// estado deshabilitado) y los controles del mapa medían 40 o 44 px según la
// pantalla. Todo lo que se aprieta manejando mide 48 px y va a ancho completo:
// se toca con el pulgar y sin mirar mucho.
//
// Spec 050 (diseño del dueño, 2026-11-30): lo sólido lleva una sombra de su mismo
// color; dentro de una tarjeta el botón mide 44; los de solo ícono, 48 × 48.

/** El «clic» físico al apretar. */
export const PULSAR = "transition-transform active:scale-[0.97]";
const APAGADO = "disabled:pointer-events-none disabled:opacity-50";
const BASE = `flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold ${PULSAR} ${APAGADO}`;

/** La acción del paso: una por pantalla. */
export const BOTON_PRINCIPAL = `${BASE} bg-brand text-brand-foreground shadow-[0_6px_16px_var(--sombra-marca)]`;

/** La alternativa al lado o debajo del principal. */
export const BOTON_SECUNDARIO = `${BASE} border border-separator bg-card text-foreground`;

/** La alternativa con el color de marca en el texto («Quitar», «Seguir escaneando»). */
export const BOTON_MARCA = `${BASE} border border-separator bg-card text-brand`;

/** Pedido entregado. */
export const BOTON_OK = `${BASE} bg-ok text-white shadow-[0_6px_16px_var(--sombra-ok)]`;

/** No se entrega. */
export const BOTON_PELIGRO = `${BASE} bg-danger text-white shadow-[0_6px_16px_var(--sombra-peligro)]`;

/** Solo texto, de marca («Agregar pedido manualmente», «Ver las 27 líneas»). */
export const BOTON_TEXTO = `flex h-11 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-brand ${PULSAR} ${APAGADO}`;

/** Se suma a un botón que va dentro de una tarjeta: 44 px. */
export const CHICO = "h-11 text-sm";

/**
 * Los que van de a dos en una grilla. `min-w-0` no es decorativo: un elemento de
 * grilla tiene `min-width: auto`, así que el botón de texto más largo se
 * ensanchaba por encima de su columna y pisaba el hueco. Sin `whitespace-nowrap`
 * una etiqueta larga parte en dos renglones en vez de desbordar la píldora.
 */
export const BOTON_RESULTADO = `flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-center text-sm font-semibold leading-tight ${PULSAR} ${APAGADO}`;

/** Cerrar, ayuda, llamar en una fila: solo un ícono, sin fondo, 48 × 48 (spec 050). */
export const BOTON_ICONO = `flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface disabled:opacity-40`;

/** Los redondos que flotan sobre el mapa (menú, centrar, escanear): 44, como el diseño. */
export const BOTON_REDONDO = `flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-float ${PULSAR}`;

/** La píldora de contorno con texto de marca («Agregar guía», «Agregar pedido»). */
export const PILDORA = `inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-separator bg-card px-3.5 text-sm font-semibold text-brand ${PULSAR} ${APAGADO}`;
