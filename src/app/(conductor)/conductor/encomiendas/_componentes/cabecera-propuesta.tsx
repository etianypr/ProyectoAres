"use client";

// La cabecera del panel de la ruta propuesta, que además es su tirador (dueño,
// 2026-11-19, spec 041: «ruta propuesta debería poder deslizarse»). Abajo queda
// solo la cabecera con los km y el tiempo, y el mapa con la ruta a la vista (O7);
// arriba, el detalle. Se desliza o se toca, como la hoja del día.
//
// Spec 050 (O3, O4, O7): blanca sobre crema, con el cuadrado de la ruta, el título
// grande y, a la derecha, la acción de la cabecera (invertir el orden).

import { useRef } from "react";
import { Route } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { NumParada } from "./num-parada";
import { HOJA_CABECERA, TIRADOR, TITULO_HOJA } from "./superficies";

/** Lo que tiene que moverse el dedo para que cuente como deslizar y no como toque. */
const UMBRAL_PX = 24;

export function CabeceraPropuesta({
  titulo,
  subtitulo,
  accion,
  plegada,
  onPlegada,
}: {
  titulo: string;
  subtitulo: React.ReactNode;
  /** El botón de la derecha (invertir); se toca sin deslizar el panel. */
  accion?: React.ReactNode;
  plegada: boolean;
  onPlegada: (plegada: boolean) => void;
}) {
  const inicioY = useRef<number | null>(null);

  function soltar(y: number) {
    if (inicioY.current == null) return;
    const delta = y - inicioY.current;
    inicioY.current = null;
    if (delta > UMBRAL_PX) onPlegada(true);
    else if (delta < -UMBRAL_PX) onPlegada(false);
    else onPlegada(!plegada);
  }

  return (
    <div
      onPointerDown={(e) => {
        inicioY.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => soltar(e.clientY)}
      onPointerCancel={() => (inicioY.current = null)}
      className={cn("-mx-4 shrink-0 cursor-grab select-none px-4 pb-3.5 active:cursor-grabbing", HOJA_CABECERA)}
      style={{ touchAction: "none" }}
    >
      {/* El tirador es el botón para el teclado; el dedo y el mouse los toma toda la cabecera. */}
      <button
        type="button"
        aria-expanded={!plegada}
        aria-label={plegada ? "Abrir ruta propuesta" : "Cerrar ruta propuesta"}
        onClick={(e) => e.detail === 0 && onPlegada(!plegada)}
        className="mx-auto mb-1.5 mt-2.5 block"
      >
        <span className={cn("block", TIRADOR)} />
      </button>
      <div className="mt-1 flex items-center gap-3">
        <NumParada>
          <Route className="h-5 w-5" />
        </NumParada>
        <div className="min-w-0 flex-1">
          <h2 className={TITULO_HOJA}>{titulo}</h2>
          {subtitulo}
        </div>
        {accion ? (
          // Sin esto el panel se queda con el dedo (setPointerCapture) y el botón no recibe el toque.
          <div onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            {accion}
          </div>
        ) : null}
      </div>
    </div>
  );
}
