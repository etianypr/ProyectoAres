"use client";

// Las opciones de un lugar en duda (calle en varios lugares o solo la calle), abiertas y con
// «Elegir» (dueño, 2026-11-16: «no queda lo suficientemente claro que se puede elegir»). Cada
// una con un mapa ancho donde se leen las calles, su población y sector, y las calles que la
// cruzan, para distinguirla de las otras. La usan el paso «Listo» de Cargar guía y el ⚠ del
// formulario del pedido.
//
// Spec 050 (diseño del dueño, 2026-11-30): todas las opciones a la vista, una bajo otra (se
// baja para ver las demás, sin «+ N más»); la que calza con la guía lleva una ficha verde
// sobre su mapa.

import { AlertTriangle, Check } from "lucide-react";
import { MapaPunto } from "@/components/direccion/mapa-punto";
import { cn } from "@/lib/comun/utils";
import type { OpcionLugar, ProblemaGuardado } from "@/lib/encomiendas/problemas";
import { BOTON_PRINCIPAL, CHICO } from "./botones";
import { FICHA_SOLIDA_OK } from "./fichas";
import { TEXTO_2 } from "./superficies";

/** El título del ⚠: solo el estado, sin instrucción; el botón «Elegir» ya dice qué hacer
 *  (dueño, 2026-11-30). «Dirección» y no el nombre de la calle: también llegan aquí las dos
 *  calles con el número en ambas y la esquina que se cruza en dos lugares. Una calle
 *  repetida que la zona del día eligió sin hallar la puerta llega como solo la calle (spec 049). */
export function tituloLugarEnDuda(x: Extract<ProblemaGuardado, { opciones: unknown }>): string {
  return x.tipo === "calle_repetida"
    ? `Dirección en ${x.opciones.length} lugares distintos`
    : "Solo calle encontrada · ubicación aproximada";
}

export function OpcionesDeLugar({
  problema: x,
  ocupado,
  onElegir,
  encabezado,
  enTarjeta = false,
}: {
  problema: Extract<ProblemaGuardado, { opciones: unknown }>;
  ocupado: boolean;
  onElegir: (o: OpcionLugar) => void;
  /** Lo que va arriba del título (la OF y la dirección, en «Listo»). */
  encabezado?: React.ReactNode;
  /** La tarjeta del pedido que se está resolviendo en «Listo»: blanca y con contorno de marca. */
  enTarjeta?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5",
        enTarjeta && "rounded-tarjeta bg-card p-3.5 shadow-[0_0_0_1.5px_var(--brand),0_8px_24px_rgb(196_73_26/0.14)]",
      )}
    >
      {encabezado}
      <p className="flex items-start gap-1.5 text-sm font-semibold text-brand">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{tituloLugarEnDuda(x)}</span>
      </p>
      <ul className="grid gap-2.5">
        {x.opciones.map((o) => (
          <li key={`${o.lat},${o.lng}`} className="overflow-hidden rounded-campo border border-separator bg-card text-foreground">
            <div className="relative">
              <MapaPunto lat={o.lat} lng={o.lng} etiqueta={o.direccion} alto={120} zoom={16.3} />
              {o.calza ? (
                <span className={cn(FICHA_SOLIDA_OK, "absolute bottom-[9px] right-16")}>
                  <Check className="h-3 w-3" />
                  Coincide con la dirección
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2 p-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate text-[15px] font-semibold">{o.direccion}</p>
                {o.detalle ? <p className={cn(TEXTO_2, "truncate")}>{o.detalle}</p> : null}
                {o.cruces && o.cruces.length > 0 ? <p className={cn(TEXTO_2, "truncate")}>Cruza con: {o.cruces.join(" · ")}</p> : null}
              </div>
              <button type="button" disabled={ocupado} onClick={() => onElegir(o)} className={cn(BOTON_PRINCIPAL, CHICO, "w-auto px-[18px]")}>
                Elegir
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
