import { uuidv7 } from "@/lib/comun/uuid";
import { STORES, escribir } from "../idb";
import { enFila } from "./fila";
import { leerPedido, leerRuta } from "./lecturas";
import { avisoVacio } from "./migrar";
import { PROBLEMAS_DE_LUGAR, type ProblemaGuardado } from "@/lib/encomiendas/problemas";
import type { OrigenCarga, Pedido, PropuestaIAGuardada, Ruta } from "./tipos";

/** Lo que el formulario edita: el resto del pedido lo maneja el almacén. */
export type DatosPedido = Pick<Pedido, "nombre" | "telefono" | "direccion" | "lat" | "lng" | "notas"> &
  /** El paquete (spec 003). Si no viene, se conserva el que tenía. */
  Partial<Pick<Pedido, "of" | "referencia">> &
  /** POR PAGAR y bultos corregidos a mano (spec 033, por-pagar). Si no vienen, se conservan. */
  Partial<Pick<Pedido, "porPagar" | "montoPorPagar" | "bultos">> &
  /** El teléfono se escribió a mano en el formulario. Sin esto, se conserva la marca mientras el
   *  número siga siendo el mismo. */
  Partial<Pick<Pedido, "telefonoAMano" | "nombreAMano">>;

/** Crea (sin id) o actualiza (con id) un pedido del día `fecha`. Devuelve el
 *  guardado. Editar no cambia la fecha de un pedido existente. */
export function guardarPedido(
  datos: DatosPedido,
  fecha: string,
  id?: string,
  /** Solo para uno nuevo: de dónde vino y sus ⚠. El paquete que no estaba en la guía entra
   *  sin ⚠ (spec 049). */
  nuevo?: { origen: OrigenCarga; problemas?: ProblemaGuardado[] },
): Promise<Pedido> {
  return enFila(async () => {
    const anterior = id ? await leerPedido(id) : null;

    const pedido: Pedido = {
      ...datos,
      id: anterior?.id ?? id ?? uuidv7(),
      fecha: anterior?.fecha ?? fecha,
      // Editar un pedido no lo reabre ni lo cierra: eso solo pasa al marcar.
      llamada: anterior?.llamada ?? "pendiente",
      resultado: anterior?.resultado ?? "pendiente",
      horaLlamada: anterior?.horaLlamada ?? null,
      horaResultado: anterior?.horaResultado ?? null,
      eventoResultado: anterior?.eventoResultado ?? null,
      // Corregir un teléfono o una dirección tampoco borra lo que el receptor
      // ya contestó. Si el conductor cambia el número porque el anterior estaba
      // mal, esa respuesta era de otra persona y hay que descartarla — pero eso
      // lo decide reiniciarDisponibilidad(), no un guardado cualquiera.
      disponibilidad: anterior?.disponibilidad ?? "pendiente_respuesta",
      bloqueHorarioId: anterior?.bloqueHorarioId ?? null,
      aviso: anterior?.aviso ?? avisoVacio(),
      cargadoEn: anterior?.cargadoEn ?? new Date().toISOString(),
      of: datos.of !== undefined ? datos.of : (anterior?.of ?? null),
      referencia: datos.referencia !== undefined ? datos.referencia : (anterior?.referencia ?? null),
      fotoId: anterior?.fotoId ?? null,
      bultos: datos.bultos !== undefined ? datos.bultos : (anterior?.bultos ?? null),
      bultosEscaneados: anterior?.bultosEscaneados ?? [],
      porPagar: datos.porPagar !== undefined ? datos.porPagar : (anterior?.porPagar ?? null),
      montoPorPagar: datos.montoPorPagar !== undefined ? datos.montoPorPagar : (anterior?.montoPorPagar ?? null),
      folioGuia: anterior?.folioGuia ?? null,
      origenCarga: anterior?.origenCarga ?? nuevo?.origen ?? "manual",
      // Editar conserva los ⚠; cambiar la dirección o el punto quita los que
      // hablaban del lugar de antes (spec 022, FR-002).
      problemas: anterior
        ? anterior.direccion !== datos.direccion || anterior.lat !== datos.lat || anterior.lng !== datos.lng
          ? anterior.problemas.filter((x) => !PROBLEMAS_DE_LUGAR.has(x.tipo))
          : anterior.problemas
        : (nuevo?.problemas ?? []),
      // El teléfono escrito a mano sigue marcado mientras sea el mismo número.
      ...(datos.telefonoAMano || (anterior?.telefonoAMano && anterior.telefono === datos.telefono) ? { telefonoAMano: true as const } : {}),
      // Lo mismo el nombre corregido a mano.
      ...(datos.nombreAMano || (anterior?.nombreAMano && anterior.nombre === datos.nombre) ? { nombreAMano: true as const } : {}),
      // Editar no le quita «Dejar como pendiente» (el ↻ del carril).
      ...(anterior?.postergado ? { postergado: true as const } : {}),
      // La dirección de la etiqueta se sigue ofreciendo mientras la del pedido sea la misma (spec 049).
      ...(anterior?.direccionEtiqueta && anterior.direccion === datos.direccion ? { direccionEtiqueta: anterior.direccionEtiqueta } : {}),
    };

    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, pedido));
    return pedido;
  });
}

/** Marca (o desmarca, con el «Deshacer») un pedido dejado con «Dejar como pendiente». Devuelve
 *  cómo estaba, o null si ya no existe. */
export function anotarPostergado(id: string, postergado: boolean): Promise<boolean | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido) return null;
    const { postergado: antes, ...sinMarca } = pedido;
    const cambiado: Pedido = postergado ? { ...sinMarca, postergado: true } : sinMarca;
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, cambiado));
    return antes === true;
  });
}

/** Fija las coordenadas de varios pedidos de una vez, sin tocar el resto de sus
 *  datos: se usa al reintentar ubicar direcciones que habían fallado (ver
 *  ../generar-ruta.ts). Los que ya no existan se ignoran en silencio — el conductor
 *  pudo borrarlos mientras corría la geocodificación. */
export function fijarCoordenadas(
  coordenadas: { id: string; lat: number; lng: number }[],
): Promise<void> {
  if (coordenadas.length === 0) return Promise.resolve();
  return enFila(async () => {
    const actuales = await Promise.all(coordenadas.map((c) => leerPedido(c.id)));

    await escribir([STORES.pedidos], ({ guardar }) => {
      actuales.forEach((pedido, i) => {
        if (!pedido) return;
        const { lat, lng } = coordenadas[i];
        guardar(STORES.pedidos, { ...pedido, lat, lng });
      });
    });
  });
}

/** «Mantener la de la guía» (spec 049): la dirección de la etiqueta queda guardada como
 *  decidida, y escanear de nuevo esa misma etiqueta no la vuelve a ofrecer. */
export function mantenerDireccionDeGuia(id: string): Promise<Pedido | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido?.direccionEtiqueta) return pedido;
    const cambiado: Pedido = { ...pedido, direccionEtiqueta: { ...pedido.direccionEtiqueta, mantenerGuia: true } };
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, cambiado));
    return cambiado;
  });
}

/** Cambia la dirección de un pedido y su punto (spec 005: la etiqueta dice otra
 *  cosa que la guía). Sin punto queda "sin ubicar": el de antes era de la otra
 *  dirección y dejarlo mandaría al conductor al lugar equivocado. El orden de la
 *  ruta no se toca; para reordenar se rehace la ruta. */
export function cambiarDireccion(
  id: string,
  direccion: string,
  punto: { lat: number; lng: number } | null,
  /** Se suma a las notas del pedido (por ejemplo, qué decía antes de corregirla). */
  nota: string | null = null,
): Promise<Pedido | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido) return null;
    const notas = nota ? (pedido.notas ? `${pedido.notas} · ${nota}` : nota) : pedido.notas;
    const { direccionEtiqueta: _etiqueta, ...sinEtiqueta } = pedido;
    void _etiqueta;
    const cambiado: Pedido = {
      // La oferta de la etiqueta era para la dirección de antes (spec 049).
      ...sinEtiqueta,
      direccion,
      notas,
      lat: punto?.lat ?? null,
      lng: punto?.lng ?? null,
      // Los ⚠ del lugar de antes ya no valen (spec 022).
      problemas: pedido.problemas.filter((x) => !PROBLEMAS_DE_LUGAR.has(x.tipo)),
    };
    // La propuesta de la IA era para la dirección de antes: ya no vale.
    delete cambiado.propuestaIA;
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, cambiado));
    return cambiado;
  });
}

/** Anota el teléfono del receptor (ya normalizado) sin tocar el resto: al
 *  confirmar una corrección de la IA en «Cargar la guía» (dueño, 2026-11-13).
 *  Solo en el teléfono, como el del formulario. */
/** Guarda en el pedido lo que propuso la IA (dueño, 2026-11-13): si la app se
 *  cierra con la propuesta a la vista, al volver sigue ahí sin preguntar de nuevo. */
export function guardarPropuestaIA(id: string, propuesta: PropuestaIAGuardada): Promise<Pedido | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido) return null;
    const cambiado: Pedido = { ...pedido, propuestaIA: propuesta };
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, cambiado));
    return cambiado;
  });
}

export function fijarTelefono(id: string, telefono: string): Promise<Pedido | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido) return null;
    // Siempre a mano (✎ en el escáner, «Cargar guía», el formulario): lo leído después no lo pisa.
    const cambiado: Pedido = { ...pedido, telefono, telefonoAMano: true };
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, cambiado));
    return cambiado;
  });
}

/** El nombre corregido con ✎ en el escáner (dueño, 2026-12-03): lo leído después no lo pisa. */
export function fijarNombre(id: string, nombre: string): Promise<Pedido | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido) return null;
    const cambiado: Pedido = { ...pedido, nombre, nombreAMano: true };
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, cambiado));
    return cambiado;
  });
}

/** Todo lo que se le quitó al teléfono al eliminar un pedido, en una sola pieza.
 *  Es lo que hace que "Deshacer" pueda existir: sin esto, eliminar es definitivo
 *  y el conductor perdería la dirección y el teléfono del receptor —que escribió a
 *  mano— por un roce en la pantalla.
 *
 *  Se guarda en memoria y no en la base: si la app se cierra durante la ventana
 *  para deshacer, el recibo se pierde y la eliminación queda firme. Es el fallo
 *  que corresponde — lo contrario, un pedido que reaparece solo al día siguiente,
 *  es el que no se puede explicar. */
export type PedidoEliminado = {
  /** Con su llamada y su resultado: restaurarlo no reabre nada. */
  pedido: Pedido;
  /** En qué lugar de la ruta estaba, o null si estaba fuera de ella. Restaurar
   *  lo pone de vuelta AHÍ y no al final: el conductor eliminó por error, no
   *  reordenó. */
  posicion: number | null;
};

/** Elimina un pedido del teléfono y lo saca de la ruta del día si estaba ahí.
 *  Devuelve el recibo para restaurarlo (ver restaurarPedido), o null si ya no
 *  existía — dos toques en el mismo botón no son un error.
 *
 *  No toca la cola de eventos: lo que ya se marcó de este pedido está contado y
 *  así debe quedar. Los eventos no llevan el id del pedido (ver ActividadPorEnviar), así
 *  que no queda nada apuntando a un pedido que no existe. */
export function borrarPedido(id: string): Promise<PedidoEliminado | null> {
  return enFila(async () => {
    const pedido = await leerPedido(id);
    if (!pedido) return null;

    const ruta = await leerRuta(pedido.fecha);
    const indice = ruta ? ruta.orden.indexOf(id) : -1;
    const rutaSinPedido =
      ruta && indice >= 0 ? { ...ruta, orden: ruta.orden.filter((x) => x !== id) } : null;

    await escribir([STORES.pedidos, STORES.rutas], ({ guardar, borrar }) => {
      borrar(STORES.pedidos, id);
      if (rutaSinPedido) guardar(STORES.rutas, rutaSinPedido);
    });

    // El aviso va dentro del pedido: restaurarlo no vuelve a avisarle a nadie.
    return { pedido, posicion: indice >= 0 ? indice : null };
  });
}

/** Vuelve a poner un pedido eliminado tal como estaba, lugar en la ruta incluido.
 *
 *  Idempotente: restaurar dos veces el mismo recibo lo deja una sola vez en la
 *  ruta. Hace falta porque el aviso de "Deshacer" vive sobre el mapa y se puede
 *  tocar dos veces antes de que la pantalla se rehaga. */
export function restaurarPedido(eliminado: PedidoEliminado): Promise<void> {
  const { pedido, posicion } = eliminado;
  return enFila(async () => {
    const ruta = await leerRuta(pedido.fecha);
    let rutaConPedido: Ruta | null = null;
    if (ruta && posicion != null && !ruta.orden.includes(pedido.id)) {
      const orden = [...ruta.orden];
      // Acotado al largo actual: mientras el aviso estaba a la vista pudieron
      // eliminarse otros pedidos, y en ese caso el lugar que le toca es el final.
      orden.splice(Math.min(posicion, orden.length), 0, pedido.id);
      rutaConPedido = { ...ruta, orden };
    }

    await escribir([STORES.pedidos, STORES.rutas], ({ guardar }) => {
      guardar(STORES.pedidos, pedido);
      if (rutaConPedido) guardar(STORES.rutas, rutaConPedido);
    });
  });
}
