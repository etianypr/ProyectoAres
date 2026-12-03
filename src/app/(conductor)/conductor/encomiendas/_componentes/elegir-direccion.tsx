"use client";

// La etiqueta trae otra dirección que la guía (spec 049; no es ⚠): solo se elige entre las dos,
// la leída ahora y la que estaba en la guía (dueño, 2026-12-01: «debería salir solamente una
// selección entre la que se leyó ahora y la que estaba en la guía antes»). Sin mensaje ni más
// botones: un toque en una la deja. La usan el escáner en vivo, el de Google y el formulario.

import { useState } from "react";
import { FileText, Loader2, Tag, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { PULSAR } from "./botones";
import { ICONO_CUADRADO, LISTA, TEXTO_2 } from "./superficies";

export function ElegirDireccion({
  etiqueta,
  guia,
  ocupado,
  onEtiqueta,
  onGuia,
  className,
}: {
  /** La dirección leída en la etiqueta. */
  etiqueta: string;
  /** La que tiene el pedido, de la guía. */
  guia: string;
  /** Se está guardando la elección (usar la de la etiqueta la ubica). */
  ocupado: boolean;
  onEtiqueta: () => void;
  onGuia: () => void;
  className?: string;
}) {
  // La tocada lleva la ruedita mientras se guarda (ubicar la de la etiqueta puede tardar).
  const [tocada, setTocada] = useState<"etiqueta" | "guia" | null>(null);
  return (
    <div role="group" aria-label="Dirección del pedido" className={cn(LISTA, className)}>
      <Opcion
        icono={Tag}
        rotulo="Etiqueta"
        direccion={etiqueta}
        ocupado={ocupado}
        girando={ocupado && tocada === "etiqueta"}
        onClick={() => {
          setTocada("etiqueta");
          onEtiqueta();
        }}
      />
      <Opcion
        icono={FileText}
        rotulo="Guía"
        direccion={guia}
        ocupado={ocupado}
        girando={ocupado && tocada === "guia"}
        onClick={() => {
          setTocada("guia");
          onGuia();
        }}
      />
    </div>
  );
}

function Opcion({
  icono: Icono,
  rotulo,
  direccion,
  ocupado,
  girando,
  onClick,
}: {
  icono: LucideIcon;
  rotulo: string;
  direccion: string;
  ocupado: boolean;
  girando: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={ocupado}
      onClick={onClick}
      className={cn(
        "flex min-h-16 w-full items-center gap-3 border-t border-divider px-3.5 py-2.5 text-left first:border-t-0 active:bg-surface disabled:opacity-60",
        PULSAR,
      )}
    >
      <span className={ICONO_CUADRADO}>
        <Icono className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn(TEXTO_2, "block font-semibold")}>{rotulo}</span>
        <span className="block text-[15px] font-semibold leading-snug">{direccion}</span>
      </span>
      {girando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" /> : null}
    </button>
  );
}
