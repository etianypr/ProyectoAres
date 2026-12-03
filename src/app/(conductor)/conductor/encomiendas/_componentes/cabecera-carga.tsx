"use client";

// La cabecera mientras se carga el auto (spec 027, paso 4). Antes, con la ruta
// recién armada y el auto vacío en la central, la cabecera ya era la parada 1
// con «Pedido entregado», y el avance de la carga quedaba adentro de la hoja. Lo
// que se hace en ese momento es escanear: eso va acá, a la vista con la hoja
// cerrada. «Salir a repartir» no bloquea (ver use-carga-auto.ts): con paquetes
// sin escanear pide un segundo toque en el mismo lugar (spec 033, salir-repartir).
//
// Spec 050 (C1, C8): el paquete en su cuadrado, la cuenta y la barra en lo blanco; los
// botones sobre crema (`AccionesHoja`), como en «Cargar guía».

import { Package, ScanLine, Truck } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { CargaAuto } from "../_hooks/use-carga-auto";
import { useSegundoToque } from "../_hooks/use-segundo-toque";
import { BOTON_PRINCIPAL, BOTON_TEXTO, CHICO, PULSAR } from "./botones";
import { AccionesHoja } from "./hoja";
import { NumParada } from "./num-parada";

export function CabeceraCarga({
  carga,
  guardando,
  onEscanear,
  onSalir,
}: {
  carga: CargaAuto;
  guardando: boolean;
  onEscanear: () => void;
  onSalir: () => void;
}) {
  const { escaneados, total } = carga;
  const faltan = carga.faltan.length;
  const salida = useSegundoToque();
  return (
    <>
      <div className="flex items-center gap-3 pt-1">
        <NumParada>
          <Package className="h-5 w-5" />
        </NumParada>
        <p className="min-w-0 flex-1">
          <span className="text-2xl font-extrabold tabular-nums">{escaneados}</span>{" "}
          <span className="text-sm font-medium text-muted">
            de {total} {total === 1 ? "paquete escaneado" : "paquetes escaneados"}
          </span>
        </p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-divider">
        <div
          className="h-full rounded-full bg-ok transition-[width] duration-500"
          style={{ width: `${total > 0 ? (escaneados / total) * 100 : 0}%` }}
        />
      </div>
      <AccionesHoja>
        <button type="button" onClick={onEscanear} className={BOTON_PRINCIPAL}>
          <ScanLine className="h-5 w-5" />
          {escaneados === 0 ? "Escanear paquete" : "Seguir escaneando"}
        </button>
        <button
          type="button"
          disabled={guardando}
          onClick={() => (faltan > 0 ? salida.tocar(onSalir) : onSalir())}
          className={
            salida.armado
              ? cn("flex w-full items-center justify-center gap-1.5 rounded-full bg-danger-bg font-semibold text-danger", CHICO, PULSAR)
              : BOTON_TEXTO
          }
        >
          <Truck className="h-4 w-4" />
          {salida.armado ? `Faltan ${faltan} · Iniciar de todos modos` : "Iniciar ruta"}
        </button>
      </AccionesHoja>
    </>
  );
}
