"use client";

// El campo «Buscar OF o dirección» de la hoja, donde estaban «Sin escanear» y «Faltan» (dueño,
// 2026-12-01). Se ve como un campo pero es un botón: el buscador se abre a pantalla completa
// (buscar-pedido.tsx), para que el teclado no pelee con la hoja.

import { Search } from "lucide-react";
import { PULSAR } from "./botones";

export function CampoBuscar({ onBuscar }: { onBuscar: () => void }) {
  return (
    <button
      type="button"
      onClick={onBuscar}
      className={`flex h-12 w-full items-center gap-2 rounded-[14px] bg-card px-3.5 text-left text-[15px] text-muted shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(var(--shadow-ink)/0.05)] ${PULSAR}`}
    >
      <Search className="h-5 w-5 shrink-0 text-brand" />
      Buscar OF o dirección
    </button>
  );
}
