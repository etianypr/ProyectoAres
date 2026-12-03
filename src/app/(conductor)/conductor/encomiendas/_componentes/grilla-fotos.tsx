"use client";

// Las fotos de la guía juntadas, en el lugar del visor (spec 050, diseño del dueño, V2G11 y
// V2G12): una grilla de 3 × 2 con cada foto, su número y «Quitar», y los lugares libres
// punteados («Foto 4», «Foto 5»…), que se tocan para sacar otra. Se abre tocando «Fotos N»
// en el pie, al llegar al tope de 6 y con la pregunta «¿Descartar…?». Antes era una tira
// chica sobre el pie.

import { Plus, X } from "lucide-react";
import { MAX_FOTOS_GUIA } from "@/lib/encomiendas/lectura/contrato";
import type { FotoGuia } from "./fotos-guia";

export function GrillaFotos({
  fotos,
  leyendo,
  onQuitar,
  onAgregar,
}: {
  fotos: FotoGuia[];
  leyendo: boolean;
  onQuitar: (id: string) => void;
  /** Un lugar libre: sacar otra foto. */
  onAgregar: () => void;
}) {
  const libres = Math.max(0, MAX_FOTOS_GUIA - fotos.length);
  return (
    <ul aria-label="Fotos tomadas" className="grid min-h-[260px] flex-1 grid-cols-3 grid-rows-2 gap-2.5">
      {fotos.map((f, i) => (
        <li key={f.id} className="relative overflow-hidden rounded-xl border border-separator bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto local del teléfono */}
          <img src={f.url} alt={`Foto ${i + 1} de la guía`} className="h-full w-full object-cover" />
          <span className="absolute bottom-1.5 left-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-foreground/80 text-xs font-bold tabular-nums text-white">
            {i + 1}
          </span>
          <button
            type="button"
            disabled={leyendo}
            onClick={() => onQuitar(f.id)}
            aria-label={`Quitar foto ${i + 1}`}
            className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-foreground/70 text-white disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
      {Array.from({ length: libres }, (_, k) => fotos.length + k + 1).map((n) => (
        <li key={`libre-${n}`}>
          <button
            type="button"
            disabled={leyendo}
            onClick={onAgregar}
            aria-label={`Agregar foto ${n}`}
            className="flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-border-strong text-xs font-semibold text-muted active:bg-surface disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Foto {n}
          </button>
        </li>
      ))}
    </ul>
  );
}
