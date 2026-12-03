"use client";

// El sello al cerrar una parada (dueño, 2026-12-02; elegido en la maqueta
// https://claude.ai/artifact/Hbw5CY7hM1uA1PuaEA3LS5): un círculo que rebota sobre la hoja, verde
// con el ✓ que se dibuja y dos ondas (entregado), ámbar con el ↻ que gira (pendiente) o rojo con la
// ✕ que se sacude, suave (descartado). Dura ~1 s, no tapa toques y la parada que sigue entra
// debajo, como siempre. Las animaciones están en tema-dashund.css (`.sello-*`).

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCw, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { alCelebrar, type CierreParada } from "../_hooks/celebrar";

const MS_SELLO = 1150;

export function SelloResultado() {
  const [sello, setSello] = useState<{ cierre: CierreParada; n: number } | null>(null);

  useEffect(() => alCelebrar((cierre) => setSello((s) => ({ cierre, n: (s?.n ?? 0) + 1 }))), []);
  useEffect(() => {
    if (!sello) return;
    const reloj = window.setTimeout(() => setSello(null), MS_SELLO);
    return () => window.clearTimeout(reloj);
  }, [sello]);

  // En el body: dentro del carril quedaría bajo la hoja (su capa es z-mapa).
  if (!sello || typeof document === "undefined") return null;
  return createPortal(
    <div
      key={sello.n}
      aria-hidden
      className={cn("sello-resultado pointer-events-none fixed left-1/2 top-[64%] z-sobre-hoja -ml-[52px] -mt-[52px] h-[104px] w-[104px]", `sello-${sello.cierre}`)}
    >
      {sello.cierre === "no_entregado" ? null : (
        <>
          <span className="sello-onda" />
          <span className="sello-onda sello-onda-2" />
        </>
      )}
      <span className="sello-disco">
        {sello.cierre === "entregado" ? (
          <svg viewBox="0 0 24 24" className="h-[54px] w-[54px]" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <path className="sello-trazo" d="M20 6 9 17l-5-5" />
          </svg>
        ) : sello.cierre === "pendiente" ? (
          <RotateCw className="sello-gira h-[50px] w-[50px]" strokeWidth={2.6} />
        ) : (
          <X className="h-[54px] w-[54px]" strokeWidth={3} />
        )}
      </span>
    </div>,
    document.body,
  );
}
