"use client";

// Los tres pasos de «Cargar guía» bajo el título (dueño, 2026-11-13, maqueta A):
// Fotos · Revisar · Listo. Spec 050 (diseño del dueño): una raya de 4 px y un círculo de
// 20 px por paso; el hecho lleva ✓ y el actual va en negrita, además del color (ningún
// estado solo por color). «Listo» no lleva ✓ antes de tiempo. El paso hecho se toca para
// volver a él (dueño, 2026-11-14).

import { CircleHelp, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { BOTON_ICONO } from "./botones";
import { TITULO_VENTANA } from "./ventana-hoja";

const PASOS = ["Fotos", "Revisar", "Listo"] as const;

export function PasosGuia({
  actual,
  puede,
  onIr,
}: {
  actual: 1 | 2 | 3;
  /** A qué pasos se puede ir tocándolos (al 3 se llega solo creando). */
  puede?: { 1: boolean; 2: boolean };
  onIr?: (paso: 1 | 2) => void;
}) {
  return (
    <ol className="grid grid-cols-3 gap-2 px-4 pb-4" aria-label="Pasos">
      {PASOS.map((nombre, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const hecho = n < actual;
        const esActual = n === actual;
        const tocable = n !== 3 && n !== actual && onIr != null && Boolean(puede?.[n]);
        const contenido = (
          <>
            <span className={cn("h-1 rounded-full", hecho || esActual ? "bg-brand" : "bg-separator")} />
            <span
              className={cn(
                "flex items-center gap-1.5 text-[13px]",
                hecho ? "font-semibold text-brand" : esActual ? "font-bold text-foreground" : "font-medium text-muted",
              )}
            >
              <span
                className={cn(
                  "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold",
                  hecho || esActual ? "bg-brand text-brand-foreground" : "text-muted shadow-[inset_0_0_0_1.5px_var(--border-strong)]",
                )}
              >
                {hecho ? <span aria-label="hecho">✓</span> : n}
              </span>
              {nombre}
            </span>
          </>
        );
        return (
          <li key={nombre} aria-current={esActual ? "step" : undefined}>
            {tocable ? (
              <button
                type="button"
                onClick={() => onIr(n)}
                aria-label={`Ir a ${nombre}`}
                className="flex w-full flex-col gap-2 text-left active:opacity-60"
              >
                {contenido}
              </button>
            ) : (
              <span className="flex flex-col gap-2">{contenido}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** La fila de arriba de «Cargar guía»: el título, la Ayuda y cerrar. */
export function CabeceraGuia({
  onAyuda,
  onCerrar,
  ocupado,
}: {
  onAyuda: () => void;
  onCerrar: () => void;
  /** Ubicando direcciones o con ⚠ por resolver: no se puede cerrar. */
  ocupado: boolean;
}) {
  return (
    <>
      <h2 className={TITULO_VENTANA}>Cargar guía</h2>
      <button type="button" onClick={onAyuda} aria-label="Ayuda" className={BOTON_ICONO}>
        <CircleHelp className="h-5 w-5" />
      </button>
      <button type="button" onClick={onCerrar} disabled={ocupado} aria-label="Cerrar" className={BOTON_ICONO}>
        <X className="h-5 w-5" />
      </button>
    </>
  );
}

/** El título grande del paso 1 (spec 050): qué se está haciendo. */
export function tituloPaso(paso: "fotos" | "pegar", { leyendo, nomina }: { leyendo: boolean; nomina: boolean }): string {
  if (paso === "pegar") return "Pega el texto de la guía";
  if (leyendo) return "Leyendo la guía";
  return nomina ? "Escanea la nómina" : "Fotografía la guía";
}
