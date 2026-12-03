"use client";

// «◎ N cerca» (spec 023; dueño, 2026-11-08): las paradas a menos de 300 m de la
// activa, abajo a la derecha del mapa, a la izquierda de «Centrar» (dueño,
// 2026-11-09). Al tocarla se abre una lista compacta —una línea por parada, para
// tapar poco el mapa— y esas paradas se marcan en el mapa; tocar una fila lleva
// el mapa a ella (use-vista-cercanas.ts). «Ahora» la deja como la próxima, con
// «Deshacer» y el aviso por su OF (spec 033, use-reordenar.ts). Elegirlas no
// consulta nada: línea recta y el orden guardado. Solo en ARES: la burbuja es
// nativa y sumarla obligaría a otra APK.

import { createPortal } from "react-dom";
import { formatDistancia } from "@/lib/comun/format";
import { cn } from "@/lib/comun/utils";
import { formatoOf } from "@/lib/encomiendas/paquete";
import type { Cercana } from "../_hooks/paradas-cercanas";
import { BOTON_MARCA } from "./botones";
import { CASCADA, retrasoCascada } from "./movimiento";

export function ParadasCercanas({
  cercanas,
  abierta,
  setAbierta,
  enfocar,
  guardando,
  onHacerAhora,
}: {
  cercanas: Cercana[];
  abierta: boolean;
  setAbierta: (abierta: boolean) => void;
  /** Lleva el mapa a esa parada. */
  enfocar: (c: Cercana) => void;
  guardando: boolean;
  /** Ya no se usa aquí (spec 050): se llama desde la fila de la ruta del día. */
  onLlamar?: (c: Cercana) => void;
  /** La deja como la próxima y lo avisa (el error, si falla, ya queda a la vista). */
  onHacerAhora: (c: Cercana) => Promise<unknown>;
}) {
  if (cercanas.length === 0) return null;

  async function hacerAhora(c: Cercana) {
    setAbierta(false);
    await onHacerAhora(c);
  }

  return (
    // Sin `relative`: la lista se ancla a la fila de controles (ControlesMapa), que
    // llega al borde derecho; anclada a la píldora se salía por la izquierda.
    <div>
      {/* Sobre la hoja (portal, z-sobre-hoja): dentro de la capa de los controles quedaba debajo de
          la hoja abierta y no se veía (revisión 2026-12-01). */}
      {abierta ? createPortal(
        <>
          {/* Tocar fuera de la lista la cierra. */}
          <button type="button" aria-label="Cerrar" onClick={() => setAbierta(false)} className="fixed inset-0 z-sobre-hoja cursor-default" />
          {/* P6 (spec 050): la lista flota arriba, bajo la barra, con una tarjeta por parada. Llamar
              va en la fila de la ruta del día, no aquí. */}
          <ul className="fixed inset-x-3 top-[186px] z-sobre-hoja flex flex-col gap-2">
            {cercanas.map((c, i) => (
              <li key={c.pedido.id} style={retrasoCascada(i)} className={cn(CASCADA, "flex items-center gap-2.5 rounded-2xl bg-card py-1.5 pl-2.5 pr-1.5 shadow-float")}>
                <button
                  type="button"
                  onClick={() => enfocar(c)}
                  aria-label={`Ver en el mapa: ${c.secuencia == null ? "fuera de la ruta" : `parada ${c.secuencia}`}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[var(--naranja-dashund)] text-[13px] font-bold tabular-nums text-[var(--naranja-dashund)]">
                    {c.secuencia ?? "+"}
                  </span>
                  <span className="min-w-0 truncate font-mono text-sm font-semibold tabular-nums">
                    {c.pedido.of ? `OF ${formatoOf(c.pedido.of)}` : c.pedido.direccion} · {formatDistancia(c.metros)}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => void hacerAhora(c)}
                  className={cn(BOTON_MARCA, "h-10 w-auto shrink-0 px-4 text-sm")}
                >
                  Ahora
                </button>
              </li>
            ))}
          </ul>
        </>,
        document.body,
      ) : null}
      <button
        type="button"
        onClick={() => setAbierta(!abierta)}
        aria-expanded={abierta}
        className="relative flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold text-foreground shadow-float active:scale-[0.97]"
      >
        {/* La mira del diseño (spec 050, Controles): dos círculos y la aguja, en marca. */}
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-brand" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <path d="M12 12 18 6" />
        </svg>
        {cercanas.length} cerca
      </button>
    </div>
  );
}
