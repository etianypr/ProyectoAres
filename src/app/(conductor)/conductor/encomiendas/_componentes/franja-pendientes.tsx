"use client";

// La franja de lo que falta corregir en la ruta propuesta (spec 037). Una dirección
// quedó lejos de las demás, o sin ubicar, y con varias a la vez se olvida cuál es:
// la franja la deja siempre a la vista, pegada a los botones, con «Editar» y
// «Mantener». Con ediciones hechas ofrece «Recalcular ruta»: el orden se rehace
// cuando el conductor lo pide, no con cada corrección. Spec 050 (O5): tarjeta amarilla
// con los botones centrados; «Editar» lleno y lo demás con contorno.

import { MapPinOff, Pencil, RefreshCw } from "lucide-react";
import { formatDistancia } from "@/lib/comun/format";
import { cn } from "@/lib/comun/utils";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import type { PedidoUbicado } from "@/lib/encomiendas/local/generar-ruta";
import type { ParadaLejana } from "@/lib/encomiendas/local/generar-ruta/lejanas";

type PendienteDeCorregir = {
  pedidoId: string;
  direccion: string;
  /** Qué tiene: «A 3,2 km del resto · agrega 4,1 km», «Sin ubicar». */
  motivo: string;
  /** Una lejana se puede dejar en la ruta; una sin ubicar no tiene punto adonde ir. */
  sePuedeMantener: boolean;
};

/** Lo que falta corregir, en el orden de la ruta y con los sin ubicar al final. Un
 *  pedido sin ubicar al que ya se le puso punto deja de ser pendiente: entra a la
 *  ruta al recalcular. */
export function pendientesDeCorregir(
  paradas: PedidoUbicado[],
  lejanas: ParadaLejana[],
  sinUbicar: Pedido[],
  numero: (i: number) => number,
): PendienteDeCorregir[] {
  return [
    ...lejanas.flatMap((l) => {
      const i = paradas.findIndex((p) => p.id === l.pedidoId);
      if (i < 0) return [];
      return [
        {
          pedidoId: l.pedidoId,
          direccion: l.direccion,
          motivo: `Parada ${numero(i)} · a ${formatDistancia(l.metrosAlResto)} del resto, agrega ${formatDistancia(l.metrosQueSuma)}`,
          sePuedeMantener: true,
        },
      ];
    }),
    ...sinUbicar
      .filter((p) => p.lat == null || p.lng == null)
      .map((p) => ({ pedidoId: p.id, direccion: p.direccion, motivo: "Sin ubicar · queda fuera de la ruta", sePuedeMantener: false })),
  ];
}

const BOTON = "flex h-10 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50";
/** Lo de contorno sobre el amarillo. */
const CONTORNO = "border border-warn/30 bg-card text-warn";
/** La tarjeta: radio 18, con un borde del mismo amarillo. */
const TARJETA_AVISO = "rounded-tarjeta p-3.5 shadow-[0_1px_2px_rgb(var(--shadow-ink)/0.05)] ring-1 ring-warn/20";

export function FranjaPendientes({
  pendientes,
  conCambios,
  ocupada,
  recalculando,
  onEditar,
  onMantener,
  onRecalcular,
}: {
  pendientes: PendienteDeCorregir[];
  /** Hubo ediciones y el orden sigue siendo el de antes. */
  conCambios: boolean;
  /** Algo está pasando (guardando, invirtiendo): no se toca nada. */
  ocupada: boolean;
  recalculando: boolean;
  onEditar: (pedidoId: string) => void;
  onMantener: (pedidoId: string) => void;
  onRecalcular: () => void;
}) {
  if (pendientes.length === 0 && !conCambios) return null;
  const primera = pendientes[0];
  const bloqueada = ocupada || recalculando;

  const recalcular = (
    <button
      type="button"
      onClick={onRecalcular}
      disabled={bloqueada}
      className={cn(BOTON, primera ? CONTORNO : "ml-auto bg-brand text-brand-foreground")}
    >
      <RefreshCw className={cn("h-3.5 w-3.5", recalculando && "animate-spin")} />
      {recalculando ? "Recalculando…" : "Recalcular ruta"}
    </button>
  );

  // Sin pendientes: lo único que queda es aplicar lo corregido.
  if (!primera) {
    return (
      <div className={cn("flex shrink-0 items-center gap-2 bg-card text-sm font-semibold", TARJETA_AVISO, "py-2.5 ring-border")}>
        <Pencil className="h-4 w-4 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate">Direcciones corregidas</span>
        {recalcular}
      </div>
    );
  }

  return (
    <div className={cn("flex shrink-0 flex-col gap-3 bg-warn-bg text-warn", TARJETA_AVISO)} data-franja-pendientes>
      <div className="flex items-start gap-2">
        <MapPinOff className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {pendientes.length > 1 ? `Corregir 1 de ${pendientes.length} · ` : "Corregir · "}
            {primera.direccion || "Sin dirección"}
          </p>
          <p className="truncate text-xs font-medium">{primera.motivo}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button type="button" onClick={() => onEditar(primera.pedidoId)} disabled={bloqueada} className={cn(BOTON, "bg-warn text-white")}>
          <Pencil className="h-3.5 w-3.5" />
          Editar
        </button>
        {primera.sePuedeMantener ? (
          <button type="button" onClick={() => onMantener(primera.pedidoId)} disabled={bloqueada} className={cn(BOTON, CONTORNO)}>
            Mantener
          </button>
        ) : null}
        {conCambios ? recalcular : null}
      </div>
    </div>
  );
}
