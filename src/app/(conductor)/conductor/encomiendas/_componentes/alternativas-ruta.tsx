"use client";

// Las alternativas de la ruta propuesta (sale de vista-previa-ruta.tsx; spec 050, O4).
// Solo aparecen cuando hay algo que comparar: una ruta cuando es claramente la mejor
// y hasta tres cuando las diferencias son útiles (lo decide `elegirUtiles`). Cada una
// dice lo que el conductor necesita para decidir: cuánto se maneja, cuántos clientes
// ya confirmaron y a cuántos se les llegaría fuera de su horario.

import { Check } from "lucide-react";
import { formatDistancia } from "@/lib/comun/format";
import { cn } from "@/lib/comun/utils";
import type { EstrategiaRuta, PropuestaRuta } from "@/lib/encomiendas/local/generar-ruta";
import { TEXTO_2 } from "./superficies";

type Alternativa = PropuestaRuta["alternativas"][number];

function detalle(a: Alternativa): string {
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  return [
    plural(a.paradas.length, "parada", "paradas"),
    a.confirmados > 0 ? `✓ ${plural(a.confirmados, "confirmado", "confirmados")}` : null,
    a.pendientesDeContacto > 0 ? `${a.pendientesDeContacto} por llamar` : null,
    a.bloquesIncumplidos > 0
      ? `◷ ${a.bloquesIncumplidos} fuera de horario`
      : a.bloquesCumplidos > 0
        ? `◷ ${a.bloquesCumplidos} en horario`
        : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function AlternativasRuta({
  alternativas,
  elegida,
  cambiando,
  bloqueadas,
  onElegir,
}: {
  alternativas: Alternativa[];
  elegida: EstrategiaRuta;
  /** La que está pidiendo su trazado. */
  cambiando: EstrategiaRuta | null;
  bloqueadas: boolean;
  onElegir: (estrategia: EstrategiaRuta) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Alternativas" className="flex shrink-0 flex-col gap-1.5">
      {alternativas.map((a) => {
        const puesta = a.estrategia === elegida;
        return (
          <button
            key={a.estrategia}
            type="button"
            role="radio"
            aria-checked={puesta}
            onClick={() => onElegir(a.estrategia)}
            disabled={bloqueadas || cambiando != null}
            className={cn(
              "flex items-start gap-2.5 rounded-[14px] border-[1.5px] px-3.5 py-2.5 text-left shadow-[0_1px_2px_rgb(var(--shadow-ink)/0.05)] transition-colors disabled:opacity-60",
              puesta ? "border-brand bg-brand-soft" : "border-divider bg-card active:bg-background",
            )}
          >
            {/* La puesta lleva su tilde, no solo el color: se mira a pleno sol. */}
            <span
              className={cn(
                "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2",
                puesta ? "border-brand bg-brand text-white" : "border-divider bg-card",
              )}
            >
              {puesta ? <Check className="h-2.5 w-2.5" strokeWidth={4} /> : null}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-semibold">
                {a.titulo} · <span className="font-mono">{formatDistancia(a.metrosEstimados)}</span>
                {cambiando === a.estrategia ? <span className="font-normal text-muted"> · calculando…</span> : null}
              </span>
              <span className={TEXTO_2}>{detalle(a)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
