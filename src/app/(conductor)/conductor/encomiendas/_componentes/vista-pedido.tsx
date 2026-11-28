"use client";

// El formulario de un pedido dentro de la hoja (sale de pantalla.tsx, spec 002
// T037). Resolviendo los ⚠, «Siguiente» pasa al que viene sin guardar. ←, ✕ y
// atrás cierran sin preguntar (dueño, 2026-11-14: «Guardar o descartar» no sirve).

import { useCallback, useState } from "react";
import { ArrowLeft, ChevronRight, X } from "lucide-react";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import type { EtiquetaParaPedido } from "../_hooks/guardar-etiqueta-viva";
import { PedidoFormLocal, type CambiosForm } from "./pedido-form-local";
import { OtraDireccionEtiqueta } from "./otra-direccion-etiqueta";
import { ProblemasPedido } from "./problemas-pedido";
import { BOTON_ICONO } from "./botones";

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
  titulo,
  onCerrar,
  onSiguiente,
  onGuardado,
}: {
  /** Sin esto, es uno nuevo. */
  pedido?: Pedido;
  /** Lo leído de una etiqueta que no estaba en la guía (spec 005; dueño, 2026-11-25). */
  etiqueta?: EtiquetaParaPedido;
  /** Día de trabajo de un pedido nuevo. */
  fecha: string;
  /** Resolviendo los ⚠ de a uno (spec 027): "⚠ 1 de 4". */
  titulo?: string;
  onCerrar: () => void;
  /** Resolviendo los ⚠ y con más por delante: pasa al siguiente sin guardar. */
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
  return (
    <>
      {/* Dos controles que hacen lo mismo, a propósito: la flecha de la
          izquierda es "volver a la lista" y la cruz de la derecha es "cerrar
          esto". El conductor va a buscar una o la otra según de dónde venga, y
          ninguna de las dos está donde el pulgar tape la primera línea del
          formulario. */}
      <div className="flex shrink-0 items-center gap-1 border-b border-divider px-2 py-2">
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Volver"
          className={BOTON_ICONO}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <p className="min-w-0 flex-1 truncate font-semibold">
          {titulo ?? (pedido ? "Editar pedido" : "Nuevo pedido")}
        </p>
        {onSiguiente ? (
          <button
            type="button"
            onClick={onSiguiente}
            className="flex h-9 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-sm font-semibold text-brand active:bg-background"
          >
            Siguiente
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className={BOTON_ICONO}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Sus ⚠ guardados, con su salida, arriba del formulario (spec 022).
          Resolver uno cuenta como guardar: resolviendo los ⚠, abre el siguiente.
          Escribiendo se esconden: con el teclado arriba tapaban el campo y sus
          sugerencias (dueño, 2026-11-09). */}
      {pedido && !escribiendo ? (
        <ProblemasPedido pedido={pedido} telefono={cambios.telefono} onResuelto={() => onGuardado(null)} />
      ) : null}
      {/* La dirección de la etiqueta: una opción, no un ⚠ (spec 049). */}
      {pedido && !escribiendo ? <OtraDireccionEtiqueta pedido={pedido} onResuelto={() => onGuardado(null)} /> : null}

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
        <PedidoFormLocal pedido={pedido} fecha={fecha} etiqueta={etiqueta} onGuardado={onGuardado} onCambios={alCambiar} />
      </div>
    </>
  );
}
