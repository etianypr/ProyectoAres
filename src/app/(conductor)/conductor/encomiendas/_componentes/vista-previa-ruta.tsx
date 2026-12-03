"use client";

// Previsualización de la ruta recién calculada: se muestra ANTES de guardarla,
// con el recorrido dibujado en el mapa detrás (ver ruta-mapa.tsx, prop "previa")
// y acá el detalle — cuántas paradas, cuántos kilómetros, cuánto va a demorar y
// en qué orden va a pasar.
//
// Va como panel fijo sobre la hoja deslizable y no dentro de ella: la hoja
// abierta tapa tres cuartos de la pantalla, y lo que hay que ver justo ahora es
// el mapa con la ruta propuesta. La hoja se cierra sola al aparecer esto (ver
// BottomSheet, prop "senalCerrar").
//
// ----------------------------------------------------------------------------
// LA COMPARACIÓN SOLO APARECE CUANDO HAY ALGO QUE COMPARAR
//
// El documento principal es explícito: una sola ruta cuando es claramente la
// mejor, y hasta tres solo cuando las diferencias son útiles. Eso ya lo decidió
// el cálculo (ver elegirUtiles en generar-ruta.ts); acá la regla se traduce en
// una condición sola — con una alternativa no se dibuja ningún selector.
//
// Es la diferencia entre ayudar y estorbar. Un conductor con treinta pedidos y el
// motor andando no quiere elegir entre tres opciones que valen lo mismo; quiere
// que le digan por dónde arrancar.

import { useState } from "react";
import { AlertTriangle, Check, CloudOff, PackageCheck, Trash2, X } from "lucide-react";
import { formatDistancia, formatDuracion } from "@/lib/comun/format";
import { cn } from "@/lib/comun/utils";
import { nombreVisible } from "@/lib/encomiendas/paquete";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import { avisoSinTrazado, type EstrategiaRuta, type PedidoUbicado, type PropuestaRuta } from "@/lib/encomiendas/local/generar-ruta";
import type { QuitadoDeLaPropuesta } from "../_hooks/use-propuesta";
import { useAtrasPropio } from "../_hooks/use-atras-propio";
import { useSegundoToque } from "../_hooks/use-segundo-toque";
import { AlternativasRuta } from "./alternativas-ruta";
import { BotonInvertir, CifrasRuta, textoInvertida } from "./cifras-ruta";
import { ListaPropuesta } from "./lista-propuesta";
import { FranjaPendientes, pendientesDeCorregir } from "./franja-pendientes";
import { BOTON_PRINCIPAL } from "./botones";
import { CabeceraPropuesta } from "./cabecera-propuesta";
import { BotonCentrar } from "./controles-mapa";
import { HOJA, TEXTO_2 } from "./superficies";

/** El aviso amarillo (`caja-aviso` del diseño, O5). */
function Advertencia({ icono, children }: { icono: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex shrink-0 items-start gap-2 rounded-xl bg-warn-bg px-3 py-2 text-[13px] font-medium leading-[1.35] text-warn">
      <span className="mt-0.5 shrink-0">{icono}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

export function VistaPreviaRuta({
  propuesta,
  onUsar,
  onElegir,
  onDescartar,
  quitado,
  onQuitar,
  onDeshacerQuitar,
  onInvertir,
  onVer,
  onEditar,
  onMantener,
  onRecalcular,
  onCentrar,
}: {
  propuesta: PropuestaRuta;
  /** Guarda la ruta en el teléfono (ver confirmarRutaLocal). */
  onUsar: () => Promise<void>;
  /** Cambia a otra alternativa. Pide su trazado, así que tarda un momento. */
  onElegir: (estrategia: EstrategiaRuta) => Promise<void>;
  onDescartar: () => void;
  /** El último pedido eliminado de la propuesta, para deshacerlo. */
  quitado: QuitadoDeLaPropuesta | null;
  /** Elimina el pedido (del teléfono y de la propuesta). */
  onQuitar: (pedidoId: string) => Promise<void>;
  onDeshacerQuitar: () => Promise<void>;
  /** «Invertir orden de ruta»: al revés, u otra vez como la propuso ARES (spec 024). */
  onInvertir: () => Promise<void>;
  /** Tocar una fila lleva el mapa a su pin (spec 033). */
  onVer?: (p: PedidoUbicado) => void;
  /** Abre el formulario del pedido por corregir (spec 037). */
  onEditar: (pedido: Pedido) => void;
  /** La lejana se queda en la ruta. */
  onMantener: (pedidoId: string) => void;
  /** Vuelve a optimizar con las direcciones corregidas. */
  onRecalcular: () => Promise<void>;
  /** «Centrar» sobre el panel recogido (O7): la ruta entera otra vez en el mapa. */
  onCentrar: () => void;
}) {
  const [guardando, setGuardando] = useState(false);
  // Deslizada hacia abajo: la cabecera, la ✕ y «Usar esta ruta», y el mapa con la ruta a
  // la vista (spec 041). Para eso pantalla.tsx deja la hoja del día invisible (no
  // desmontada) mientras haya propuesta.
  const [plegada, setPlegada] = useState(false);
  // La ✕ pide un segundo toque (spec 033, descartar-propuesta): rearmarla cuesta
  // 16 s con 86 paradas. Atrás no la descarta (pantalla.tsx): desarma la ✕.
  const descarte = useSegundoToque();
  useAtrasPropio(descarte.armado, () => descarte.desarmar());
  const [cambiando, setCambiando] = useState<EstrategiaRuta | null>(null);
  const [error, setError] = useState<string | null>(null);
  // «Recalcular ruta» tarda lo que el armado (spec 037): mientras, no se toca nada.
  const [recalculando, setRecalculando] = useState(false);

  async function elegir(estrategia: EstrategiaRuta) {
    if (estrategia === propuesta.elegida) return;
    setError(null);
    setCambiando(estrategia);
    try {
      await onElegir(estrategia);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo calcular la ruta.");
    } finally {
      setCambiando(null);
    }
  }

  async function recalcular() {
    setError(null);
    setRecalculando(true);
    try {
      await onRecalcular();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo recalcular la ruta.");
    } finally {
      setRecalculando(false);
    }
  }

  async function usar() {
    setError(null);
    setGuardando(true);
    try {
      await onUsar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la ruta en el dispositivo.");
    } finally {
      setGuardando(false);
    }
  }

  const {
    paradas,
    distanciaM,
    duracionS,
    sinUbicar,
    sinTrazado,
    motivoSinTrazado,
    cerradas,
    alternativas,
    elegida,
    lejanas,
  } = propuesta;

  const actual = alternativas.find((a) => a.estrategia === elegida) ?? alternativas[0];
  // Mientras llega el trazado del orden invertido no se toca nada: usarla
  // guardaría el trazado viejo, y otra inversión volvería a consultar (spec 024).
  const invirtiendo = propuesta.esperaTrazado === true;
  const ocupada = guardando || invirtiendo || recalculando || cambiando != null;
  // Con una sola no hay nada que comparar, y es el caso normal: si nadie eligió
  // horario, las tres estrategias dan el mismo orden.
  const hayQueComparar = alternativas.length > 1;

  // Los números arrancan DESPUÉS de las paradas ya cerradas hoy, que al guardar
  // quedan primero (ver guardarRuta): así el "5" de esta lista es el mismo "5"
  // que va a mostrar el mapa y la ruta del día cuando la acepte.
  const numero = (i: number) => cerradas + i + 1;

  const pendientes = pendientesDeCorregir(paradas, lejanas ?? [], sinUbicar, numero);

  const cuantas = paradas.length === 1 ? "1 parada" : `${paradas.length} paradas`;
  const invertida = propuesta.deAres != null;

  return (
    // Columna con tope de alto: en un teléfono chico, una ruta larga más dos avisos podía
    // empujar los botones fuera de la pantalla. Lo único que cede espacio es la lista de
    // paradas (min-h-0 flex-1); el resumen y los botones están siempre a la vista. El tope
    // es la altura media del diseño (480 de 844, O3): arriba queda el mapa con la ruta.
    <div data-propuesta-ruta className={cn("sube-y-frena relative flex max-h-[57dvh] flex-col gap-3 px-4 pb-5", HOJA)}>
      {/* Recogida, el mapa vuelve a tener sus controles, 20 px sobre el panel (O7). */}
      {plegada ? (
        <div className="absolute bottom-full right-3 mb-5">
          <BotonCentrar siguiendo={false} onCentrar={onCentrar} etiqueta="Mostrar la ruta entera" />
        </div>
      ) : null}

      <CabeceraPropuesta
        titulo={hayQueComparar && !plegada ? "Elegir ruta" : "Ruta propuesta"}
        plegada={plegada}
        onPlegada={setPlegada}
        subtitulo={
          plegada ? (
            // Recogida: los km y el tiempo en la cabecera, que es lo único que se ve (O7).
            <p className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-sm font-semibold">
              {distanciaM != null ? <span>{formatDistancia(distanciaM)}</span> : null}
              {duracionS != null ? <span>{formatDuracion(duracionS)}</span> : null}
              <span className="font-sans font-medium text-muted">{cuantas}</span>
            </p>
          ) : (
            <p className={TEXTO_2}>
              {cuantas}
              {hayQueComparar ? ` · ${alternativas.length} alternativas` : ""}
              {invertida ? ` · ${textoInvertida(distanciaM, propuesta.deAres?.distanciaM ?? null)}` : ""}
            </p>
          )
        }
        accion={
          plegada ? null : (
            <BotonInvertir invertida={invertida} invirtiendo={invirtiendo} bloqueado={guardando || recalculando || cambiando != null} onInvertir={onInvertir} />
          )
        }
      />

      {/* Plegada se oculta y no se desmonta: al abrirla, la lista sigue donde estaba. */}
      <div className={cn("min-h-0 flex-1 flex-col gap-3", plegada ? "hidden" : "flex")}>
        {/* Con alternativas, cada una dice sus km (O4); con una sola, las cifras (O3). */}
        {hayQueComparar ? (
          <AlternativasRuta
            alternativas={alternativas}
            elegida={elegida}
            cambiando={cambiando}
            bloqueadas={ocupada}
            onElegir={(e) => void elegir(e)}
          />
        ) : (
          <CifrasRuta distanciaM={distanciaM} duracionS={duracionS} invirtiendo={invirtiendo} />
        )}

        {actual.bloquesIncumplidos > 0 ? (
          <Advertencia icono={<AlertTriangle className="h-4 w-4" />}>
            {actual.fueraDeHorario.length === 1
              ? `Con este orden se llegaría fuera del horario solicitado por ${actual.fueraDeHorario[0]}.`
              : `Con este orden se llegaría fuera de horario a ${actual.fueraDeHorario.length} clientes: ${actual.fueraDeHorario.join(", ")}.`}{" "}
            Se recomienda llamarlos.
          </Advertencia>
        ) : null}

        {sinTrazado ? (
          <Advertencia icono={<CloudOff className="h-4 w-4" />}>{avisoSinTrazado(motivoSinTrazado)}</Advertencia>
        ) : null}

        {quitado ? (
          <p className="flex shrink-0 items-center gap-2 rounded-xl bg-card px-3 py-1.5 text-xs shadow-[0_0_0_1px_var(--border)]">
            <Trash2 className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">Eliminado: {nombreVisible(quitado.parada)}</span>
            <button
              type="button"
              onClick={() => void onDeshacerQuitar()}
              disabled={invirtiendo}
              className="shrink-0 rounded-full px-2 py-1 font-semibold text-brand active:bg-background"
            >
              Deshacer
            </button>
          </p>
        ) : null}

        <ListaPropuesta
          paradas={paradas}
          numero={numero}
          onVer={onVer}
          onQuitar={(id) => void onQuitar(id)}
          ocupada={ocupada}
        />

        {cerradas > 0 ? (
          <p className={cn(TEXTO_2, "flex shrink-0 items-start gap-2 px-1")}>
            <PackageCheck className="mt-px h-3.5 w-3.5 shrink-0 text-ok" />
            <span className="min-w-0 flex-1">
              {cerradas === 1
                ? "La parada ya cerrada hoy se conserva."
                : `Las ${cerradas} paradas ya cerradas hoy se conservan.`}
            </span>
          </p>
        ) : null}

        {/* Lo que falta corregir (spec 037), con la dirección a la vista, pegado a los
            botones: una parada lejos de todas (terreno 2026-10-28, con lo que suma) o
            un pedido que quedó fuera por no estar ubicado. */}
        <FranjaPendientes
          pendientes={pendientes}
          conCambios={propuesta.conCambios === true}
          ocupada={ocupada}
          recalculando={recalculando}
          onEditar={(id) => {
            const pedido = [...paradas, ...sinUbicar].find((p) => p.id === id);
            if (pedido) onEditar(pedido);
          }}
          onMantener={onMantener}
          onRecalcular={() => void recalcular()}
        />
      </div>

      {/* Fuera de lo que se pliega: con el panel abajo, decidir sigue a un toque. */}
      {error ? (
        <p className="shrink-0 rounded-xl bg-danger-bg px-3 py-2 text-xs text-danger">{error}</p>
      ) : null}

      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => descarte.tocar(onDescartar)}
          disabled={ocupada}
          aria-label={descarte.armado ? "¿Descartar? Toca otra vez" : "Descartar ruta"}
          className={cn(
            "flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-full transition-transform active:scale-[0.97] disabled:opacity-50",
            descarte.armado
              ? "border-[1.5px] border-danger bg-danger-bg px-4 text-[15px] font-bold text-danger"
              : "w-12 border border-separator bg-card text-muted",
          )}
        >
          {descarte.armado ? (
            <>
              <Trash2 className="h-4 w-4" />
              ¿Descartar?
            </>
          ) : (
            <X className="h-5 w-5" />
          )}
        </button>
        <button type="button" onClick={() => void usar()} disabled={ocupada} className={BOTON_PRINCIPAL}>
          <Check className="h-5 w-5" />
          {guardando ? "Guardando…" : "Usar esta ruta"}
        </button>
      </div>
    </div>
  );
}
