"use client";

// Una fila que se abre: lo que se puede revisar pero no hace falta mirar, como
// los pedidos ya listos o la ruta de un día terminado (spec 027). Plegado, el
// resumen dice lo importante sin abrirlo. Con `titulo` (spec 050, D1 «Ruta del día · 30»):
// el ícono en su cuadrado, el título en negrita y el resumen chico debajo.

import { useState } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { ICONO_CUADRADO, TEXTO_2 } from "./superficies";

const BORDE = "shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(var(--shadow-ink)/0.05)]";

export function Plegable({
  resumen,
  titulo,
  icono: Icono,
  children,
}: {
  resumen: React.ReactNode;
  titulo?: string;
  icono?: LucideIcon;
  children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className={cn(
          "flex w-full items-center gap-3 rounded-tarjeta bg-card px-3.5 text-left text-[15px] active:bg-background",
          BORDE,
          titulo ? "py-3" : "h-12",
        )}
      >
        {Icono ? (
          <span className={ICONO_CUADRADO}>
            <Icono className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
        {titulo ? (
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-bold">{titulo}</span>
            <span className={TEXTO_2}>{resumen}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1 font-medium">{resumen}</span>
        )}
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", titulo ? "text-muted" : "text-foreground", abierto && "rotate-180")} />
      </button>
      {abierto ? children : null}
    </div>
  );
}
