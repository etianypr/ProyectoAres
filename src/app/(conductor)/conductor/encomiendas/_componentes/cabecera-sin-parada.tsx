"use client";

// La cabecera de la hoja antes de armar la ruta (spec 027, pasos 1 a 3): cargar
// la guía, resolver los ⚠ o armar la ruta. Cada paso con su botón, a la vista
// con la hoja cerrada; lo de adentro es solo lo de ese paso.
//
// Mientras se carga un pedido la cabecera se calla y queda un contador de
// pendientes: los pedidos se cargan en tanda, y armar la ruta a mitad de una tanda
// deja afuera los que faltaban.

import { AlertTriangle, Camera, Check, ChevronRight, Plus } from "lucide-react";
import type { Paso } from "../_hooks/paso-del-dia";
import { cn } from "@/lib/comun/utils";
import { NumParada } from "./num-parada";
import { formatDiaEscrito } from "@/lib/comun/format";
import { AccionesHoja } from "./hoja";
import { BOTON_PRINCIPAL, BOTON_TEXTO, PILDORA } from "./botones";
import { TITULO_HOJA } from "./superficies";


/** Con pedidos ya cargados, sumar más queda a la vista con la hoja cerrada, como al empezar
 *  el día (dueño, 2026-11-15: «ahora que tengo 21 pedidos listos debería existir la
 *  posibilidad de agregar más»). Antes eran dos enlaces chicos al final de la lista, dentro
 *  de la hoja (enlaces-hoja.tsx), y no se veían. */
function MasPedidos({ onCargarGuia, onAgregar }: { onCargarGuia: () => void; onAgregar: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button type="button" onClick={onCargarGuia} className={PILDORA}>
        Agregar guía
      </button>
      <button type="button" onClick={onAgregar} className={PILDORA}>
        Agregar pedido
      </button>
    </div>
  );
}

export function CabeceraSinParada({
  paso,
  cargando,
  pendientes,
  conProblema,
  fecha,
  onCargarGuia,
  onAgregar,
  onResolver,
  armarRuta,
}: {
  paso: Extract<Paso, "guia" | "resolver" | "ruta">;
  /** Está abierto el formulario de un pedido. */
  cargando: boolean;
  /** Pedidos pendientes, todavía sin ruta. */
  pendientes: number;
  /** Cuántos de ellos tienen un ⚠. */
  conProblema: number;
  fecha: string;
  onCargarGuia: () => void;
  onAgregar: () => void;
  /** Abre el primer pedido con ⚠ y, al guardarlo, el siguiente. */
  onResolver: () => void;
  /** El punto de partida y el botón para armar la ruta (GenerarRutaLocal), con `entre` entre
   *  los dos: con ⚠, pregunta antes. */
  armarRuta: (entre: React.ReactNode) => React.ReactNode;
}) {
  if (cargando) {
    return (
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold tabular-nums text-brand">
          {pendientes}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">
            {pendientes === 1 ? "1 pedido pendiente" : `${pendientes} pedidos pendientes`}
          </p>
          <p className="text-xs text-muted">Sin ruta asignada.</p>
        </div>
      </div>
    );
  }

  if (paso === "guia") {
    // Sin saludo: el estado y la fecha, como una app de transportes (dueño, 2026-11-15). Los
    // botones, sobre crema bajo lo blanco (spec 050, V2G1), y la hoja baja llega justo hasta
    // «Agregar pedido manualmente» (dueño, 2026-11-30).
    return (
      <>
        <div className="flex items-center gap-3 pt-1">
          <NumParada className="text-base">0</NumParada>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-muted">{formatDiaEscrito(fecha)}</p>
            <h1 className={cn(TITULO_HOJA, "mt-0.5")}>Sin pedidos para hoy</h1>
          </div>
        </div>
        <AccionesHoja>
          {/* Un solo «Cargar guía»: el día empieza por la guía (spec 005). */}
          <button type="button" onClick={onCargarGuia} className={BOTON_PRINCIPAL}>
            <Camera className="h-5 w-5" />
            Cargar guía
          </button>
          <button type="button" onClick={onAgregar} className={cn(BOTON_TEXTO, "text-sm text-muted")}>
            <Plus className="h-4 w-4" />
            Agregar pedido manualmente
          </button>
        </AccionesHoja>
      </>
    );
  }

  // «Pedidos listos» (spec 050, O1): el número de pedidos en su cuadrado y, sobre crema, el
  // punto de partida, sumar más pedidos y «Optimizar ruta». Con un ⚠ que no se resolvió en
  // «Cargar guía» (un pedido agregado a mano), la línea de abajo lo abre.
  return (
    <>
      <div className="flex items-center gap-3 pt-1">
        <NumParada className="text-base">{pendientes}</NumParada>
        <div className="min-w-0 flex-1">
          <h1 className={TITULO_HOJA}>
            {paso === "resolver" ? "Pedidos cargados" : pendientes === 1 ? "Pedido listo" : "Pedidos listos"}
          </h1>
          {paso === "resolver" ? (
            <button
              type="button"
              onClick={onResolver}
              className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-warn active:opacity-70"
            >
              <AlertTriangle className="h-4 w-4" />
              {conProblema} por resolver
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-ok">
              <Check className="h-4 w-4" />
              {pendientes === 1 ? "Ubicado" : "Todos ubicados"}
            </p>
          )}
        </div>
      </div>
      <AccionesHoja>{armarRuta(<MasPedidos onCargarGuia={onCargarGuia} onAgregar={onAgregar} />)}</AccionesHoja>
    </>
  );
}
