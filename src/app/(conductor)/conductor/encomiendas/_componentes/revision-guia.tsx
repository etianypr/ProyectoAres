"use client";

// Paso 2 de «Cargar la guía»: las líneas leídas, para corregirlas antes de crear los
// pedidos. Spec 050 (diseño del dueño):
//   · V2G8, «Revisa las líneas»: la lista entera; las con ⚠ van primero y marcadas, cerradas
//     (nota del dueño: «no debería expandirse automáticamente; cada OF se abre aparte»);
//   · V2G7, «Corrige las lecturas»: tocando la ficha «⚠ N por confirmar», las con ⚠ de a una,
//     con «Siguientes» y «Ver las N líneas» para volver a la lista.
// La cantidad va también en el botón de abajo («Confirma 3 lecturas para seguir»).

import { useState } from "react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { LineaGuia } from "@/lib/encomiendas/lectura/guia";
import { formatoOf, ofValida } from "@/lib/encomiendas/paquete";
import { confirmacion, LineasGuia, lineaConProblema, motivoLinea, TarjetaLinea } from "./lineas-guia";
import { BOTON_TEXTO } from "./botones";
import { FICHA_SOLIDA } from "./fichas";
import { FILA, LISTA, SECCION, TEXTO_2, TITULO_HOJA } from "./superficies";

export function RevisionGuia({
  lineas,
  avisos,
  onCambiar,
  onQuitar,
  onAgregar,
  arriba,
}: {
  lineas: LineaGuia[];
  avisos: string[];
  onCambiar: (i: number, cambio: Partial<LineaGuia>) => void;
  onQuitar: (i: number) => void;
  onAgregar: () => void;
  /** Lo que va arriba («Línea quitada · Deshacer»). */
  arriba?: React.ReactNode;
}) {
  /** De a una (V2G7) o la lista (V2G8). */
  const [deAUna, setDeAUna] = useState(false);
  /** La línea a la vista de a una: queda fija mientras se corrige, aunque deje de tener ⚠
   *  con el primer carácter, hasta «Confirmar» o tocar otra. */
  const [actual, setActual] = useState<number | null>(null);

  const indices = lineas.map((_, i) => i);
  const conProblema = indices.filter((i) => lineaConProblema(lineas[i]));
  const fija = actual != null && actual < lineas.length ? actual : null;
  const cola = indices.filter((i) => lineaConProblema(lineas[i]) || i === fija);
  const mostrada = fija ?? cola[0] ?? null;
  // «Sin OF o sin destino» ya lo dice cada línea; quedan el total y las repetidas.
  const otrosAvisos = avisos.filter((a) => !/sin OF o sin destino/.test(a));

  /** La próxima con ⚠ después de `i` (sin contar `i`), o la primera. */
  function siguienteDe(i: number) {
    const resto = conProblema.filter((j) => j !== i);
    return resto.find((j) => j > i) ?? resto[0] ?? null;
  }

  const avisosArriba = (
    <>
      {otrosAvisos.map((a) => (
        <p key={a} className="flex items-start gap-2 rounded-xl bg-warn-bg px-3 py-2 text-sm font-medium text-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {a}
        </p>
      ))}
      {arriba}
    </>
  );

  if (deAUna && mostrada != null) {
    const siguientes = cola.filter((i) => i !== mostrada);
    return (
      <>
        <div className="flex items-end justify-between gap-3">
          <h2 className={TITULO_HOJA}>Corrige las lecturas</h2>
          <span className={cn(FICHA_SOLIDA, "h-7 font-bold")}>
            ⚠ {cola.indexOf(mostrada) + 1} de {cola.length}
          </span>
        </div>
        {avisosArriba}
        <TarjetaLinea
          key={mostrada}
          linea={lineas[mostrada]}
          onCambiar={(c) => {
            setActual(mostrada);
            onCambiar(mostrada, c);
          }}
          onQuitar={() => {
            // La que sigue corre un lugar al quitar esta.
            const sig = siguienteDe(mostrada);
            setActual(sig == null ? null : sig > mostrada ? sig - 1 : sig);
            onQuitar(mostrada);
          }}
          onConfirmar={() => {
            onCambiar(mostrada, confirmacion(lineas[mostrada]));
            const sig = siguienteDe(mostrada);
            setActual(sig);
            if (sig == null) setDeAUna(false);
          }}
        />
        {siguientes.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className={cn(SECCION, "mt-1")}>Siguientes</h3>
            <div className={LISTA}>
              {siguientes.map((i) => {
                const l = lineas[i];
                const of = ofValida(l.of);
                return (
                  <button key={i} type="button" onClick={() => setActual(i)} className={cn(FILA, "w-full text-left active:bg-surface")}>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-mono text-sm font-semibold tabular-nums">{of ? formatoOf(of) : l.of || "Sin OF"}</span>
                      <span className={cn(TEXTO_2, "truncate")}>{l.destino || "Sin destino"}</span>
                    </span>
                    <span className={FICHA_SOLIDA}>{motivoLinea(l) ?? "Lista"}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        <button type="button" onClick={() => setDeAUna(false)} className={cn(BOTON_TEXTO, "text-sm text-muted")}>
          {lineas.length === 1 ? "Ver la línea" : `Ver las ${lineas.length} líneas`}
        </button>
      </>
    );
  }

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h2 className={TITULO_HOJA}>Revisa las líneas</h2>
        {conProblema.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setActual(null);
              setDeAUna(true);
            }}
            className={cn(FICHA_SOLIDA, "h-7 font-bold active:opacity-80")}
          >
            ⚠ {conProblema.length} por confirmar
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {avisosArriba}
      <LineasGuia lineas={lineas} onCambiar={onCambiar} onQuitar={onQuitar} onAgregar={onAgregar} />
    </>
  );
}
