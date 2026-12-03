"use client";

// El formulario de un pedido dentro de la hoja (sale de pantalla.tsx, spec 002
// T037). Resolviendo los ⚠, «Siguiente» pasa al que viene sin guardar. ←, ✕ y
// atrás cierran sin preguntar (dueño, 2026-11-14: «Guardar o descartar» no sirve).

import { useCallback, useState } from "react";
import { Package, Plus, X } from "lucide-react";
import { fijarTelefono, type Pedido } from "@/lib/encomiendas/local/almacen";
import type { EtiquetaParaPedido } from "../_hooks/guardar-etiqueta-viva";
import { PedidoFormLocal, type CambiosForm } from "./pedido-form-local";
import { OtraDireccionEtiqueta } from "./otra-direccion-etiqueta";
import { ProblemasPedido } from "./problemas-pedido";
import { NumParada } from "./num-parada";
import { TITULO_HOJA } from "./superficies";

/** El formulario de un pedido, DENTRO de la hoja deslizable (ver BottomSheet,
 *  prop "vista"): sobre el contenido y debajo de la misma cabecera.
 *
 *  Antes esto se abría como una pantalla aparte encima de todo. Se movió acá
 *  porque abrir otra pantalla para cargar un pedido rompía lo único que la app
 *  del conductor sostiene: que todo pase en el mismo lugar, sobre el mapa. La razón
 *  por la que en su momento salió de la hoja —"el formulario pelea con el gesto
 *  de arrastre"— ya no existe: la hoja se arrastra SOLO desde el tirador, así que
 *  ningún campo le roba el gesto a nada.
 *
 *  Lo que se gana además de la continuidad: la cabecera sigue siendo la parada
 *  activa con su botón, así que se puede cargar un pedido y contestar la parada
 *  que toca sin cerrar nada; y la hoja se puede bajar con el formulario a medio
 *  llenar para mirar el mapa, y volver a subirla tal como estaba.
 *
 *  Cargando uno nuevo se queda abierto después de guardar —los pedidos se cargan
 *  en tanda, uno atrás del otro— y editando se cierra, que es lo que uno espera
 *  al terminar de corregir algo.
 *
 *  Y como el formulario se queda ahí vacío, el "pedido agregado" lo dice esta
 *  vista y no el formulario: asomando desde el borde de abajo, encima de todo y
 *  sin empujar nada. Cargando en tanda, el campo del nombre no se mueve de lugar
 *  entre un pedido y el siguiente. */
export function VistaPedido({
  pedido,
  fecha,
  etiqueta,
  ofInicial,
  numero,
  onCerrar,
  onGuardado,
}: {
  /** Sin esto, es uno nuevo. */
  pedido?: Pedido;
  /** Lo leído de una etiqueta que no estaba en la guía (spec 005; dueño, 2026-11-25). */
  etiqueta?: EtiquetaParaPedido;
  /** La OF que se buscó y no está en el día (buscador, dueño 2026-12-01). */
  ofInicial?: string;
  /** Día de trabajo de un pedido nuevo. */
  fecha: string;
  /** El número de la parada, si el pedido está en la ruta (P2). */
  numero?: number;
  /** Ya no se usa (spec 050): sin «⚠ 1 de 4» en la cabecera. */
  titulo?: string;
  onCerrar: () => void;
  /** Ya no se usa (spec 050): sin «Siguiente». */
  onSiguiente?: () => void;
  /** El aviso que devuelve el formulario: null si todo salió limpio, o el texto
   *  de una advertencia que hay que dejar escrita (una dirección que no se pudo
   *  ubicar). Qué se hace con eso lo decide la pantalla, que es la que dibuja
   *  TODOS los avisos en un solo lugar (ver PilaNotificaciones). */
  onGuardado: (aviso?: string | null) => void;
}) {
  const [escribiendo, setEscribiendo] = useState(false);
  const [cambios, setCambios] = useState<CambiosForm>({ telefono: null });
  const alCambiar = useCallback((c: CambiosForm) => setCambios(c), []);
  // Resolver un ⚠ cierra el formulario: el teléfono escrito para llamar (y con el que se
  // decidió) se guarda antes, como en «Listo» (revisión 2026-12-01: se perdía).
  const resuelto = async () => {
    if (pedido && cambios.telefono && cambios.telefono !== pedido.telefono) await fijarTelefono(pedido.id, cambios.telefono).catch(() => undefined);
    onGuardado(null);
  };
  return (
    <>
      {/* La cabecera blanca de la hoja alta (spec 050, P2/M3/M11): el número de la parada (o el
          paquete sin ruta, o «+» en uno nuevo), la dirección y la X. Sin «Volver» ni «Siguiente»:
          se sale con la X o con atrás de Android, sin preguntar (dueño, 2026-11-14). */}
      <div className="flex shrink-0 items-center gap-3 bg-card px-4 pb-3.5 pt-1 shadow-[0_1px_0_var(--divider)]">
        <NumParada>{pedido ? (numero ?? <Package className="h-5 w-5" />) : <Plus className="h-5 w-5" />}</NumParada>
        <div className="min-w-0 flex-1">
          {pedido ? (
            <>
              {/* Desde la parada (P2) va solo la dirección; sin ruta (M3), «Editar pedido» encima. */}
              {numero == null ? <p className="text-xs font-semibold uppercase tracking-[0.06em] text-brand">Editar pedido</p> : null}
              <p className="line-clamp-2 text-xl font-extrabold leading-[1.15]">{pedido.direccion || "Sin dirección"}</p>
            </>
          ) : (
            <p className={TITULO_HOJA}>Nuevo pedido</p>
          )}
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label={pedido ? "Cerrar sin guardar" : "Cerrar"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-background text-muted active:bg-surface"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Sus ⚠ guardados, con su salida, arriba del formulario (spec 022).
          Resolver uno cuenta como guardar: resolviendo los ⚠, abre el siguiente.
          Escribiendo se esconden: con el teclado arriba tapaban el campo y sus
          sugerencias (dueño, 2026-11-09). */}
      {pedido && !escribiendo ? (
        <ProblemasPedido pedido={pedido} telefono={cambios.telefono} onResuelto={() => void resuelto()} />
      ) : null}
      {/* La dirección de la etiqueta: una opción, no un ⚠ (spec 049). */}
      {pedido && !escribiendo ? <OtraDireccionEtiqueta pedido={pedido} onResuelto={() => void resuelto()} /> : null}

      {/* Sin scroll ni padding propios: los pone el formulario, que necesita
          repartirlos él para dejar el botón de guardar clavado abajo y que solo
          scrollee la parte de los campos. */}
      <div
        className="min-h-0 flex-1"
        onFocus={(e) => {
          if (e.target.matches("input:not([type=checkbox]):not([type=radio]), textarea")) setEscribiendo(true);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEscribiendo(false);
        }}
      >
        <PedidoFormLocal pedido={pedido} fecha={fecha} etiqueta={etiqueta} ofInicial={ofInicial} onGuardado={onGuardado} onCambios={alCambiar} />
      </div>
    </>
  );
}
