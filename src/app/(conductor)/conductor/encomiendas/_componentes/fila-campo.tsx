"use client";

// Las filas de formulario del conductor (spec 050, diseño del dueño: Editar pedido P2/M3 y Nuevo
// pedido M11). Cada sección («Destinatario», «Entrega») es una tarjeta blanca con filas: el ícono en
// un cuadrado, la etiqueta chica y el campo. La fila activa lleva una barra naranja a la
// izquierda, el cuadrado lleno y la etiqueta en naranja (no solo el color: la barra). No usa
// ui/campo.tsx, que comparte el panel del jefe con su propio aspecto.

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { LISTA } from "./superficies";

/** El campo de texto sin caja, dentro de la fila. */
export const ENTRADA_FILA =
  "block w-full min-w-0 bg-transparent p-0 text-base font-medium text-foreground outline-none placeholder:font-medium placeholder:text-muted/55 disabled:opacity-60";

/** El título de una sección del formulario: en frase, oscuro, y una línea en bajorrelieve hasta el
 *  borde (oscura con su luz debajo, como una hendidura). Antes iba en mayúsculas grises espaciadas:
 *  «se ve muy inteligencia artificial» (dueño, 2026-12-02). */
export function TituloSeccion({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 px-1", className)}>
      <h3 className="shrink-0 text-[15px] font-bold text-foreground">{children}</h3>
      {/* Un surco: la sombra cae por dentro, arriba, y la luz queda en el borde de abajo. Va al centro
          de la minúscula (2 px más abajo que el de la caja): al centro de la mayúscula se veía alta
          junto a «Entrega» (dueño, 2026-12-02). */}
      <span aria-hidden className="h-[3px] min-w-6 flex-1 translate-y-[2px] rounded-full shadow-[inset_0_1px_1.5px_rgb(var(--shadow-ink)/0.28),0_1px_0_var(--card)]" />
    </div>
  );
}

export function SeccionForm({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 not-first:mt-2">
      <TituloSeccion>{titulo}</TituloSeccion>
      {/* Sin el overflow-hidden de LISTA: la lista de sugerencias de la dirección cuelga por debajo
          de la tarjeta y quedaba cortada (revisión 2026-12-01). Las filas redondean las esquinas. */}
      <div className={cn(LISTA, "overflow-visible [&>*:first-child]:rounded-t-tarjeta [&>*:last-child]:rounded-b-tarjeta")}>{children}</div>
    </section>
  );
}

export function FilaCampo({
  icono: Icono,
  etiqueta,
  extra,
  htmlFor,
  aviso = false,
  children,
  className,
}: {
  icono: LucideIcon;
  etiqueta: string;
  /** Lo que acompaña a la etiqueta en su renglón («· ✓ +56 9 1234 5678», «· ✓ ubicada»). */
  extra?: React.ReactNode;
  htmlFor?: string;
  /** Algo por corregir en el campo: la etiqueta en ámbar. */
  aviso?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group/fila relative flex min-h-16 items-center gap-3 border-t border-divider px-3.5 py-2 first:border-t-0",
        // La barra de la fila activa, con aire arriba y abajo.
        "before:absolute before:bottom-3 before:left-0 before:top-3 before:w-[3px] before:rounded-r before:bg-brand before:opacity-0 focus-within:before:opacity-100",
        className,
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand transition-colors group-focus-within/fila:bg-brand group-focus-within/fila:text-brand-foreground">
        <Icono className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <label
          htmlFor={htmlFor}
          className={cn(
            "block truncate text-xs font-semibold transition-colors",
            aviso ? "text-warn" : "text-muted group-focus-within/fila:text-brand",
          )}
        >
          {etiqueta}
          {extra ? <span> · {extra}</span> : null}
        </label>
        <div className="mt-0.5">{children}</div>
      </div>
    </div>
  );
}

/** Una fila que abre otra cosa («Paquete», «Agregar nota»): ícono, título, resumen y chevron. */
export function FilaAbre({
  icono: Icono,
  titulo,
  resumen,
  onClick,
  disabled,
}: {
  icono: LucideIcon;
  titulo: string;
  resumen?: string | null;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[60px] w-full items-center gap-3 border-t border-divider px-3.5 py-2 text-left first:border-t-0 active:bg-surface disabled:opacity-60"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
        <Icono className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{titulo}</span>
        {resumen ? <span className="block truncate text-xs text-muted">{resumen}</span> : null}
      </span>
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
  );
}
