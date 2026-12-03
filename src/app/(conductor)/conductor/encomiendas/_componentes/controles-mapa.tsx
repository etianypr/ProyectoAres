"use client";

// Los controles del mapa, a la derecha y 20 px sobre el borde de la hoja (sale de
// pantalla.tsx, spec 002 T037): "Centrar" y, a su izquierda, las paradas cercanas
// (spec 023). El botón de voz se fue con la navegación de ARES (spec 020).

import type { ReactNode } from "react";
import { LocateFixed } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { BOTON_REDONDO } from "./botones";
import { MAPA_SOBRE_ALTA } from "../_hooks/alturas-hoja";

export function ControlesMapa({
  altoHoja,
  siguiendo,
  onCentrar,
  alLado = null,
}: {
  /** El alto de la hoja asentada. Mientras se arrastra manda `--alto-hoja` (hoja.tsx), que
   *  la hoja actualiza sin volver a dibujar la pantalla (spec 050). */
  altoHoja: number;
  /** El mapa sigue al conductor y hay ubicación: el botón se pinta activo. */
  siguiendo: boolean;
  onCentrar: () => void;
  /** Lo que va a la izquierda de "Centrar": las paradas cercanas (dueño,
   *  2026-11-09: abajo a la derecha, al lado de "Centrar"). Su lista se abre
   *  sobre esta fila entera, así que la fila es la que queda posicionada. */
  alLado?: ReactNode;
}) {
  // Con la hoja alta no hay mapa que controlar (spec 050, P3): los controles se esconden.
  if (typeof window !== "undefined" && altoHoja >= window.innerHeight - MAPA_SOBRE_ALTA - 1) return null;
  return (
    <div className="absolute right-3 z-mapa flex items-center gap-2" style={{ bottom: `calc(var(--alto-hoja, ${altoHoja}px) + 20px)` }}>
      {alLado}
      <BotonCentrar siguiendo={siguiendo} onCentrar={onCentrar} />
    </div>
  );
}

/** «Centrar». Con la ruta propuesta va sobre su panel recogido (O7) y vuelve a mostrarla entera. */
export function BotonCentrar({ siguiendo, onCentrar, etiqueta = "Centrar y seguir mi ubicación" }: {
  siguiendo: boolean;
  onCentrar: () => void;
  etiqueta?: string;
}) {
  return (
    <button
      type="button"
      onClick={onCentrar}
      className={cn(
        BOTON_REDONDO,
        // Siguiendo: fondo y anillo de marca y una sola sombra, no solo el color del ícono
        // (specs 041 y 050).
        siguiendo ? "bg-brand-soft text-brand shadow-[inset_0_0_0_2px_var(--brand),0_2px_6px_rgb(var(--shadow-ink)/0.14)]" : "text-muted",
      )}
      aria-label={etiqueta}
      aria-pressed={siguiendo}
    >
      <LocateFixed className="h-5 w-5" />
    </button>
  );
}
