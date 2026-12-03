"use client";

// Los km y el tiempo de la ruta propuesta, y «Invertir orden de ruta» (spec 024;
// dueño, 2026-11-07: hacerla en el orden de ARES o al revés). Al revés puede medir
// distinto por los sentidos únicos, así que el estado dice cuánto: el conductor ve
// lo que cuesta antes de usarla. Spec 050 (O3): las cifras en dos tarjetas y el botón
// de invertir, cuadrado, en la cabecera; «Orden invertido · +0,4 km» va bajo el título.

import { ArrowUpDown, Clock, Loader2 } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatDistancia, formatDuracion } from "@/lib/comun/format";
import { TARJETA, TEXTO_2 } from "./superficies";

/** Menos que esto de diferencia no se muestra: es ruido del trazado. */
const METROS_DIFERENCIA_VISIBLE = 50;

const CIFRA = "font-mono text-[22px] font-semibold leading-tight tracking-tight";

export function CifrasRuta({
  distanciaM,
  duracionS,
  invirtiendo,
}: {
  distanciaM: number | null;
  duracionS: number | null;
  /** Llega el trazado del orden invertido: las cifras todavía son las de antes. */
  invirtiendo: boolean;
}) {
  if (distanciaM == null || duracionS == null) return null;
  return (
    <div className={cn("grid shrink-0 grid-cols-2 gap-2.5", invirtiendo && "opacity-50")}>
      <div className={cn(TARJETA, "px-3.5 py-2.5")}>
        <p className={CIFRA}>{formatDistancia(distanciaM)}</p>
        <p className={TEXTO_2}>incluye regreso</p>
      </div>
      {/* El tiempo de ruta, con su reloj (terreno 2026-10-28). Es manejando, sin las
          entregas: lo dice la Ayuda, no la pantalla. */}
      <div className={cn(TARJETA, "px-3.5 py-2.5")}>
        <p className={CIFRA}>{formatDuracion(duracionS)}</p>
        <p className={cn(TEXTO_2, "flex items-center gap-1")}>
          <Clock className="h-3 w-3" aria-hidden />
          tiempo de ruta
        </p>
      </div>
    </div>
  );
}

/** «Orden invertido», con lo que mide de más o de menos que el orden de ARES. */
export function textoInvertida(distanciaM: number | null, distanciaDeAresM: number | null): string {
  const diferencia = distanciaM != null && distanciaDeAresM != null ? distanciaM - distanciaDeAresM : null;
  if (diferencia == null || Math.abs(diferencia) < METROS_DIFERENCIA_VISIBLE) return "Orden invertido";
  return `Orden invertido · ${diferencia > 0 ? "+" : "−"}${formatDistancia(Math.abs(diferencia))}`;
}

/** El botón de la cabecera. Invertida, va lleno: el estado se lee también en el texto de abajo. */
export function BotonInvertir({
  invertida,
  invirtiendo,
  bloqueado,
  onInvertir,
}: {
  /** El orden está al revés del que propuso ARES. */
  invertida: boolean;
  invirtiendo: boolean;
  /** Se está guardando o recalculando la ruta. */
  bloqueado: boolean;
  onInvertir: () => Promise<void>;
}) {
  return (
    <button
      type="button"
      onClick={() => void onInvertir()}
      disabled={invirtiendo || bloqueado}
      aria-busy={invirtiendo}
      aria-pressed={invertida}
      aria-label="Invertir orden de ruta"
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] transition-transform active:scale-[0.97] disabled:opacity-50",
        invertida ? "bg-brand text-brand-foreground shadow-[0_4px_12px_var(--sombra-marca)]" : "bg-brand-soft text-brand",
      )}
    >
      {invirtiendo ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUpDown className="h-5 w-5" />}
    </button>
  );
}
