"use client";

// La cabecera con la ruta terminada (spec 027, paso 6). Spec 050 (D1): el cuadrado verde, la
// fecha, «Ruta completada» y las fichas sólidas de entregados y no entregados; sobre crema,
// «Cerrar día», que abre «Día finalizado» (D2). Va en la cabecera y no al fondo de la hoja
// como en el diseño: así se alcanza con la hoja cerrada.
//
// Spec 033: mientras corre el «Deshacer» de la última parada, el botón dice los
// segundos que faltan (antes quedaba apagado sin decir por qué); y si llegó un
// pedido con la ruta completa, lo primero es sumarlo a la ruta.

import { useEffect, useState } from "react";
import { Check, PackageCheck, Plus, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatDiaEscrito } from "@/lib/comun/format";
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO } from "./botones";
import { FICHA_SOLIDA_OK, FICHA_SOLIDA_PELIGRO } from "./fichas";
import { AccionesHoja } from "./hoja";
import { NumParada } from "./num-parada";
import { TEXTO_2, TITULO_HOJA } from "./superficies";

const FICHA_CIFRA = "h-8 justify-center text-[13px]";

export function CabeceraCierre({
  fecha,
  entregadas,
  noEntregadas,
  diaCerrado,
  onCerrarDia,
  fuera = 0,
  direccionFuera,
  deshacerHasta = null,
  onSumar,
}: {
  fecha: string;
  entregadas: number;
  noEntregadas: number;
  /** El día ya se cerró (pasó la ventana de deshacer la última parada). */
  diaCerrado: boolean;
  onCerrarDia: () => void;
  /** Pedidos pendientes con punto fuera de la ruta (llegaron tarde). */
  fuera?: number;
  /** La dirección del primero de ellos (D4). */
  direccionFuera?: string;
  /** Cuándo vence el «Deshacer» de lo último cerrado (ms), o null. */
  deshacerHasta?: number | null;
  onSumar?: () => void;
}) {
  const segundos = useSegundosHasta(diaCerrado ? null : deshacerHasta);
  const sumar = fuera > 0 && onSumar != null;
  return (
    <div className="pt-1">
      <div className="flex items-center gap-3">
        <NumParada ok>
          <Check className="h-5 w-5" aria-hidden />
        </NumParada>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-muted">{formatDiaEscrito(fecha)}</p>
          <h2 className={cn(TITULO_HOJA, "mt-0.5")}>Ruta completada</h2>
        </div>
      </div>
      {/* Sin no entregados, la verde sola a lo ancho: una ficha roja con 0 llamaría la atención. */}
      <div className={cn("mt-3 grid gap-2", noEntregadas > 0 ? "grid-cols-2" : "grid-cols-1")}>
        <span className={cn(FICHA_SOLIDA_OK, FICHA_CIFRA)}>
          <Check className="h-4 w-4" aria-hidden />
          {entregadas} {entregadas === 1 ? "entregado" : "entregados"}
        </span>
        {noEntregadas > 0 ? (
          <span className={cn(FICHA_SOLIDA_PELIGRO, FICHA_CIFRA)}>
            <X className="h-4 w-4" aria-hidden />
            {noEntregadas} {noEntregadas === 1 ? "no entregado" : "no entregados"}
          </span>
        ) : null}
      </div>
      <AccionesHoja>
        {/* D4: llegó un pedido con la ruta completa; lo primero es sumarlo, y «Cerrar día» queda al lado. */}
        {sumar ? (
          <div className="flex items-center gap-3 rounded-tarjeta bg-card px-3.5 py-3 shadow-[inset_4px_0_0_var(--brand),0_0_0_1px_var(--border),0_8px_24px_rgb(196_73_26/0.12)]">
            <NumParada className="h-9 w-9 rounded-[11px]">
              <Plus className="h-4 w-4" aria-hidden />
            </NumParada>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold text-brand">{fuera === 1 ? "1 pedido fuera de la ruta" : `${fuera} pedidos fuera de la ruta`}</span>
              {direccionFuera ? <span className={cn(TEXTO_2, "truncate")}>{direccionFuera}</span> : null}
            </span>
          </div>
        ) : null}
        <div className={cn("grid gap-2.5", sumar ? "grid-cols-2" : "grid-cols-1")}>
          <button type="button" disabled={!diaCerrado} onClick={onCerrarDia} className={sumar ? BOTON_SECUNDARIO : BOTON_PRINCIPAL}>
            <PackageCheck className={sumar ? "h-4 w-4" : "h-5 w-5"} aria-hidden />
            Cerrar día
            {segundos != null ? <span className="font-mono tabular-nums">· {segundos}</span> : null}
          </button>
          {sumar ? (
            <button type="button" onClick={onSumar} className={BOTON_PRINCIPAL}>
              <Plus className="h-4 w-4" aria-hidden />
              {fuera === 1 ? "Agregar 1 a la ruta" : `Agregar ${fuera} a la ruta`}
            </button>
          ) : null}
        </div>
      </AccionesHoja>
    </div>
  );
}

/** Los segundos que faltan hasta `hasta` (ms), contados a la vista; null sin plazo. */
function useSegundosHasta(hasta: number | null): number | null {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (hasta == null) return;
    const reloj = window.setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(reloj);
  }, [hasta]);
  if (hasta == null) return null;
  const s = Math.min(8, Math.ceil((hasta - ahora) / 1000));
  return s > 0 ? s : null;
}
