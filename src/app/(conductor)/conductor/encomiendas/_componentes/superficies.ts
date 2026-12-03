// Las superficies de la app del conductor, en un solo lugar (spec 041): la pantalla
// completa (escáner, buscar OF…), la hoja que sube desde abajo y su tirador. Cada
// una estaba escrita a mano en cada archivo, con diferencias de sombra, radio y
// margen de arriba. La capa (z-pantalla, z-ventana…) la pone cada uno.
//
// Spec 050 (diseño «Plano» del dueño, 2026-11-30): la hoja va en crema con la
// cabecera en blanco, y el contenido en tarjetas y listas blancas agrupadas. Los
// nombres siguen a `specs/050-rediseno-conductor/diseno/ares.css`.

/** Pantalla completa sobre el mapa, con el margen de la barra de estado (cámaras). */
export const PANTALLA = "animate-fade-in fixed inset-0 flex flex-col bg-background pt-[max(0.75rem,env(safe-area-inset-top))]";

/** La sombra de lo que sube desde abajo. */
const SOMBRA_HOJA = "shadow-[0_-8px_30px_rgb(var(--shadow-ink)/0.14)]";

/** La hoja que sube desde abajo: fondo crema; su cabecera va en blanco (`HOJA_CABECERA`). */
export const HOJA = `rounded-t-hoja bg-background ${SOMBRA_HOJA}`;

/** La cabecera blanca de una hoja, con su línea abajo (Editar pedido, la parada, los pasos). */
export const HOJA_CABECERA = "rounded-t-hoja bg-card shadow-[0_1px_0_var(--divider)]";

/** La ventana que es hoja alta (Cargar guía, Cerrar día, los formularios): deja ver 68 px
 *  de mapa arriba. */
export const VENTANA_HOJA = `fixed inset-x-0 bottom-0 flex flex-col overflow-hidden ${HOJA}`;

/** La barrita que se arrastra para subir o bajar una hoja. */
export const TIRADOR = "h-1.5 w-10 rounded-full bg-separator";

/** El título grande de una hoja o de un paso: 24 px, 800. */
export const TITULO_HOJA = "text-2xl font-extrabold leading-[1.15] tracking-[-0.01em]";

/** El rótulo de una sección («RUTA DEL DÍA», «CONTACTO»). */
export const SECCION = "text-xs font-semibold uppercase tracking-[0.08em] text-muted";

/** El borde de 1 px y la sombra apenas visible de lo blanco sobre crema. */
const BORDE_TARJETA = "shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(var(--shadow-ink)/0.05)]";

/** Una lista de filas en una tarjeta blanca. */
export const LISTA = `overflow-hidden rounded-tarjeta bg-card ${BORDE_TARJETA}`;

/** Una fila de `LISTA`, con su línea arriba salvo la primera. */
export const FILA = "flex items-center gap-2.5 border-t border-divider px-3.5 py-3 first:border-t-0";

/** Una tarjeta blanca suelta: radio 18 y 14 px de relleno. */
export const TARJETA = `rounded-tarjeta bg-card p-3.5 ${BORDE_TARJETA}`;

/** La fila que se destaca sin pastel: blanca con una barra de color de 4 px a la izquierda. */
export const FILA_DESTACADA = "bg-card shadow-[inset_4px_0_0_var(--brand)]";

/** El ícono en un cuadrado de color de las filas de formulario y de opciones. */
export const ICONO_CUADRADO = "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand";

/** El texto secundario de una fila (12 px, apagado). */
export const TEXTO_2 = "text-xs leading-[1.35] text-muted";
