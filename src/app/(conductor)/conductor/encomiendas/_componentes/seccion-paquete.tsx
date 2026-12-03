"use client";

// «Paquete» en el formulario del pedido (spec 033, por-pagar y no-editables): el
// cobro (No se cobra · Por pagar, con el monto), los bultos y cómo es el paquete
// en tres toques. Plegada: la mayoría de las veces llega todo con la etiqueta.
// Guarda en los campos que ya tiene el pedido; nada de esto toca el pago del
// conductor.

import { useState } from "react";
import { ChevronRight, Minus, Package, Plus } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatCLP } from "@/lib/comun/format";
import { Campo } from "@/components/ui/campo";
import { notaPaquete, referenciaOVacia, textoReferencia } from "@/lib/encomiendas/paquete";
import { borrarFoto, guardarFoto, type DatosPedido, type Pedido } from "@/lib/encomiendas/local/almacen";
import { CamposPaquete, paqueteDe, type EstadoPaquete } from "./campos-paquete";
import { cobroDelFormulario, montoEscrito } from "../_hooks/por-pagar";
import { BOTON_ICONO } from "./botones";

type Cobro = { porPagar: boolean | null; monto: string };

/** El estado de la sección y lo que se guarda con el pedido. */
export function usePaqueteForm(pedido?: Pedido) {
  const [paquete, setPaquete] = useState<EstadoPaquete>(() => paqueteDe(pedido));
  const inicial: Cobro = { porPagar: pedido?.porPagar ?? null, monto: pedido?.montoPorPagar != null ? String(pedido.montoPorPagar) : "" };
  const [cobro, setCobro] = useState<Cobro>(inicial);
  const [bultos, setBultos] = useState<number | null>(pedido?.bultos ?? null);

  const referencia = referenciaOVacia({ tipo: paquete.tipo, tamano: paquete.tamano, color: paquete.color, nota: notaPaquete(paquete.nota) });
  const { porPagar, montoPorPagar } = cobroDelFormulario(cobro.porPagar, cobro.monto);
  const sucio =
    textoReferencia(referencia) !== textoReferencia(pedido?.referencia ?? null) ||
    paquete.fotoNueva != null ||
    paquete.quitarFoto ||
    porPagar !== (pedido?.porPagar ?? null) ||
    montoPorPagar !== (pedido?.montoPorPagar ?? null) ||
    bultos !== (pedido?.bultos ?? null);

  return {
    paquete,
    cambiarPaquete: (c: Partial<EstadoPaquete>) => setPaquete((p) => ({ ...p, ...c })),
    cobro,
    setCobro,
    bultos,
    setBultos,
    sucio,
    /** Lo que va con guardarPedido. */
    datos: (): Partial<DatosPedido> => ({ referencia, porPagar, montoPorPagar, bultos }),
    /** La foto va aparte: tiene su store. */
    guardarFotoDe: async (pedidoId: string) => {
      if (paquete.fotoNueva) await guardarFoto(pedidoId, paquete.fotoNueva);
      else if (paquete.quitarFoto) await borrarFoto(pedidoId);
    },
  };
}

type PaqueteForm = ReturnType<typeof usePaqueteForm>;

/** El cobro (spec 050, M11): «No se cobra · Por pagar» en una pista gris; el elegido, lleno de
 *  marca. Sin «Por revisar» (dueño, 2026-12-02): se elige uno de los dos. Un pedido de la guía con el
 *  cobro sin leer (null) no muestra ninguno elegido hasta que se toque: guardar otra cosa no lo
 *  vuelve «No se cobra» sin que el conductor lo diga. Lo usan Nuevo pedido y la fila «Paquete». */
export function SelectorCobro({ valor, onCambiar }: { valor: boolean | null; onCambiar: (porPagar: boolean) => void }) {
  return (
    <div className="grid grid-cols-2 rounded-full bg-surface p-1" role="radiogroup" aria-label="Cobro">
      {([
        [false, "No se cobra"],
        [true, "Por pagar"],
      ] as const).map(([v, texto]) => (
        <button
          key={texto}
          type="button"
          role="radio"
          aria-checked={valor === v}
          onClick={() => onCambiar(v)}
          className={cn(
            "h-10 rounded-full text-sm",
            valor === v ? "bg-brand font-bold text-brand-foreground shadow-[0_4px_12px_var(--sombra-marca)]" : "font-semibold text-muted",
          )}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

export function SeccionPaquete({ form, fotoGuardadaId, deshabilitado }: { form: PaqueteForm; fotoGuardadaId: string | null; deshabilitado: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const { cobro, setCobro, bultos, setBultos } = form;
  const monto = montoEscrito(cobro.monto);
  const resumen = [
    cobro.porPagar === null ? "POR PAGAR por revisar" : cobro.porPagar ? `POR PAGAR ${monto != null ? formatCLP(monto) : "· monto por revisar"}` : "No se cobra",
    bultos != null && bultos > 1 ? `${bultos} bultos` : null,
    textoReferencia(form.datos().referencia ?? null),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    // Spec 050 (M3): una fila con su ícono en cuadrado, el resumen y el chevron; se abre ahí mismo.
    <div className="border-t border-divider first:border-t-0">
      <button
        type="button"
        onClick={() => setAbierta(!abierta)}
        aria-expanded={abierta}
        className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2 text-left active:bg-surface"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
          <Package className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Paquete</span>
          <span className={cn("block truncate text-xs", cobro.porPagar === null ? "font-semibold text-warn" : "text-muted")}>
            {resumen}
            {cobro.porPagar === null ? " ⚠" : ""}
          </span>
        </span>
        <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted transition-transform", abierta && "rotate-90")} />
      </button>
      {abierta ? (
        <div className="grid gap-2.5 border-t border-divider p-3">
          <p className="text-sm font-medium">Cobro</p>
          <SelectorCobro valor={cobro.porPagar} onCambiar={(porPagar) => setCobro({ ...cobro, porPagar })} />
          {cobro.porPagar ? (
            <Campo
              etiqueta="Monto"
              inputMode="numeric"
              placeholder="12.345"
              value={cobro.monto}
              onChange={(e) => setCobro({ ...cobro, monto: e.target.value })}
              className="tabular-nums"
            />
          ) : null}
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-sm font-medium">Bultos</p>
            <button
              type="button"
              aria-label="Un bulto menos"
              disabled={(bultos ?? 1) <= 1}
              onClick={() => setBultos(Math.max(1, (bultos ?? 1) - 1))}
              className={cn(BOTON_ICONO, "border border-separator text-foreground")}
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-8 text-center text-base font-bold tabular-nums">{bultos ?? 1}</span>
            <button
              type="button"
              aria-label="Un bulto más"
              onClick={() => setBultos((bultos ?? 1) + 1)}
              className={cn(BOTON_ICONO, "border border-separator text-foreground")}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <CamposPaquete valor={form.paquete} onCambiar={form.cambiarPaquete} fotoGuardadaId={fotoGuardadaId} deshabilitado={deshabilitado} />
        </div>
      ) : null}
    </div>
  );
}
