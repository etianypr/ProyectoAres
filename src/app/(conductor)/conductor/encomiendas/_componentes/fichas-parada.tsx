// La foto del paquete y las fichas de la OF y del pago, en la tarjeta de la parada (spec 046;
// dueño, 2026-11-20). Las mismas medidas que la burbuja (BurbujaVista.java): la foto ocupa lo
// que queda a la izquierda, con alto fijo, y las fichas miden 96 × 36 a la derecha, con el
// ancho de «$100.000», el mayor POR PAGAR posible. Lo que se cobra va en palabras, no solo en
// color (spec 005): POR PAGAR amarillo, PAGADO verde y, sin leer, nunca «pagado».

import { Check, Package } from "lucide-react";
import { formatCLP } from "@/lib/comun/format";
import { cn } from "@/lib/comun/utils";
import { formatoOf } from "@/lib/encomiendas/paquete";
import type { PagoDelPedido } from "../_hooks/por-pagar";

// Spec 050 (diseño del dueño, ares.css `.ficha`): 96 × 36, el rótulo en 10 px con aire entre
// letras y el valor debajo. La OF va sobre crema y sin borde; el pago sin leer, punteado.
const FICHA = "flex h-9 w-24 flex-col items-center justify-center rounded-ficha px-2 text-[10px] font-semibold leading-[1.1] tracking-[0.04em]";

/** La foto del paquete, o su lugar con un ícono si todavía no hay (se saca al escanear). */
export function FotoPaquete({ url, onAmpliar, conBorde = false }: { url: string | null; onAmpliar: () => void; conBorde?: boolean }) {
  if (!url) {
    return (
      <div className={cn("flex h-[76px] min-w-0 flex-1 items-center justify-center bg-background text-muted", conBorde ? "rounded-campo border border-border" : "rounded-xl")}>
        <Package className="h-5 w-5" aria-label="Sin foto del paquete" />
      </div>
    );
  }
  return (
    <button type="button" onClick={onAmpliar} aria-label="Ver foto del paquete" className="h-[76px] min-w-0 flex-1">
      {/* eslint-disable-next-line @next/next/no-img-element -- URL local del teléfono */}
      <img src={url} alt="" className={cn("h-full w-full object-cover", conBorde ? "rounded-campo border border-border" : "rounded-xl")} />
    </button>
  );
}

/** «OF» y su número; sin OF, «OF» sola (dueño, 2026-11-16). */
export function FichaOf({ of }: { of: string | null }) {
  return (
    <div className={cn(FICHA, "bg-background")}>
      <span className="text-muted">OF</span>
      {/* Sin el aire entre letras del rótulo: «300 000 301» en mono 12 mide ~79 px y la ficha deja
          80; con 0.04em pasaba a ~85, se salía y dejaba de verse centrada (dueño, 2026-12-01). */}
      {of ? <span className="font-mono text-xs tabular-nums tracking-normal text-foreground">{formatoOf(of)}</span> : null}
    </div>
  );
}

export function FichaPago({ pago }: { pago: PagoDelPedido | null }) {
  if (!pago) return null;
  if (pago.tipo === "pagado") {
    return (
      <div className={cn(FICHA, "flex-row gap-1 border border-ok-borde bg-ok-bg text-ok")}>
        <Check className="h-4 w-4" strokeWidth={3} />
        <span className="text-[13px] font-extrabold tracking-normal">PAGADO</span>
      </div>
    );
  }
  if (pago.tipo === "sin_leer") {
    return (
      <div className={cn(FICHA, "border-[1.5px] border-dashed border-border-strong text-muted")}>
        <span>PAGO</span>
        <span className="text-xs font-bold">Sin leer</span>
      </div>
    );
  }
  return (
    <div className={cn(FICHA, "border border-cobro-borde bg-cobro-bg text-cobro")}>
      <span>POR PAGAR</span>
      {pago.monto != null ? (
        <span className="text-[13px] font-extrabold tabular-nums tracking-normal">{formatCLP(pago.monto)}</span>
      ) : (
        <span className="text-xs font-bold tracking-normal">Por revisar</span>
      )}
    </div>
  );
}
