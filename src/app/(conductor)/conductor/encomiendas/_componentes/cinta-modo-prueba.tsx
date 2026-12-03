"use client";

// "MODO PRUEBA" arriba de todo mientras nada se envía (ver
// lib/encomiendas/local/modo-prueba.ts): que no se confunda con un día real.
// Con el GPS simulado, «Desvío» lo hace tomar otra calle para probar que ARES
// traza de nuevo desde el auto (spec 047).

import { pedirDesvio, useGpsSimulado } from "@/lib/encomiendas/local/gps-simulado";

export function CintaModoPrueba({ visible }: { visible: boolean }) {
  const simulado = useGpsSimulado();
  if (!visible) return null;
  return (
    // Como el diseño (spec 050, Carril): la píldora de adentro siempre; sin GPS simulado, apagada.
    <div className="fixed left-1/2 top-[max(0.25rem,env(safe-area-inset-top))] z-cinta flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-warn bg-warn-bg py-1 pl-3 pr-1 text-xs font-bold tracking-[0.08em] text-warn">
      <span className="pointer-events-none">MODO PRUEBA</span>
      <button
        type="button"
        disabled={!simulado}
        onClick={() => pedirDesvio()}
        className="rounded-full bg-card px-2.5 py-[3px] font-semibold tracking-normal active:opacity-60 disabled:opacity-50"
      >
        Desvío
      </button>
    </div>
  );
}
