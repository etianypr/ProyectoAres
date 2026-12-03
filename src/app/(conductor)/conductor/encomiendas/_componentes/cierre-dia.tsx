"use client";

// Cierre del día (spec 007): lo que no se entregó y la confirmación que borra del
// teléfono los datos de los destinatarios. Hoja alta (spec 050, D2/D3): antes era pantalla
// completa, y ahora sube como las demás ventanas, dejando ver el mapa arriba. Sin «Ahora
// no» (dueño, 2026-11-30): el de hoy se deja para después con la flecha atrás de Android
// (`use-boton-atras.ts`); un día anterior no se puede dejar para después.
// Con no entregados, borrar pide un segundo toque (spec 033, borrar-dia): la lista
// se va con el borrado y hay que haberlos separado antes.
//
// Lo de adentro, como D2: las tarjetas de entregados y de lo cobrado, el tiempo en ruta (desde
// «Iniciar ruta» hasta la última entrega, con las dos horas) y la lista de no entregados. Sin
// «POR PAGAR por revisar»: en el cierre solo era ruido (dueño, 2026-12-02).

import { createPortal } from "react-dom";
import { Banknote, Check, Clock, Lock, PackageCheck, Undo2 } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { useSegundoToque } from "../_hooks/use-segundo-toque";
import { horaCorta } from "../_hooks/tiempo-en-ruta";
import { useCuenta } from "../_hooks/use-cuenta";
import { formatCLP, formatDiaEscrito, formatDuracion } from "@/lib/comun/format";
import type { CierrePendiente } from "../_hooks/use-cierre-dia";
import { ListaNoEntregados } from "./lista-no-entregados";
import { BOTON_PELIGRO, BOTON_PRINCIPAL } from "./botones";
import { NumParada } from "./num-parada";
import { TARJETA, TEXTO_2, TITULO_HOJA } from "./superficies";
import { VentanaHoja } from "./ventana-hoja";

const ROTULO = "flex items-center gap-2 text-[13px] font-semibold text-muted";
const CUADRITO = "flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] text-white";

export function CierreDia({
  cierre,
  borrando,
  error,
  onConfirmar,
}: {
  cierre: CierrePendiente;
  borrando: boolean;
  error: string | null;
  onConfirmar: () => void;
}) {
  const segundo = useSegundoToque();
  // Los números cuentan hasta su valor al abrir (dueño, 2026-12-01).
  const entregadas = useCuenta(cierre.entregadas);
  const cobrado = useCuenta(cierre.cobrado);
  if (typeof document === "undefined") return null;
  const n = cierre.noEntregados.length;
  const borrar = () => (n > 0 ? segundo.tocar(onConfirmar) : onConfirmar());
  const avance = cierre.asignados > 0 ? cierre.entregadas / cierre.asignados : 0;
  const conCobro = cierre.porPagar > 0;

  return createPortal(
    <VentanaHoja
      etiqueta="Cierre del día"
      cabecera={
        // D2: el cuadrado verde con el paquete listo, la fecha y el título grande.
        <div className="flex min-w-0 flex-1 items-center gap-3 pb-2 pr-2">
          <NumParada ok className="h-14 w-14 rounded-[17px]">
            <PackageCheck className="h-7 w-7" aria-hidden />
          </NumParada>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-muted">{formatDiaEscrito(cierre.fecha)}</p>
            <h2 className={cn(TITULO_HOJA, "mt-0.5")}>{cierre.esHoy ? "Día finalizado" : "Día sin cerrar"}</h2>
          </div>
        </div>
      }
      pie={
        // D2 «Confirmar y borrar datos» con el candado; D3, el segundo toque, en rojo lleno.
        <button type="button" disabled={borrando} onClick={borrar} className={segundo.armado ? BOTON_PELIGRO : BOTON_PRINCIPAL}>
          {segundo.armado ? <Check className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
          {borrando ? "Borrando…" : segundo.armado ? "Sí, ya están separados" : "Confirmar y borrar datos"}
        </button>
      }
      className="pt-4"
    >
      <div className={cn("grid gap-2.5", conCobro ? "grid-cols-2" : "grid-cols-1")}>
        <div className={cn(TARJETA, "flex flex-col gap-2")}>
          <span className={ROTULO}>
            <span className={cn(CUADRITO, "bg-ok")}>
              <Check className="h-3.5 w-3.5" aria-hidden />
            </span>
            Entregados
          </span>
          <span>
            <b className="text-[32px] font-extrabold leading-none tabular-nums">{entregadas}</b>
            <span className="text-base font-semibold text-muted"> de {cierre.asignados}</span>
          </span>
          <div className="h-1.5 overflow-hidden rounded-full bg-divider" aria-hidden>
            {/* Se llena hasta su valor junto con el número (misma duración y curva; motion-studio). */}
            <div className="animate-llena h-full origin-left rounded-full bg-ok" style={{ transform: `scaleX(${avance})` }} />
          </div>
        </div>
        {conCobro ? (
          <div className={cn(TARJETA, "flex flex-col gap-2")}>
            <span className={ROTULO}>
              <span className={cn(CUADRITO, "bg-brand")}>
                <Banknote className="h-3.5 w-3.5" aria-hidden />
              </span>
              Cobrado
            </span>
            <span className="font-mono text-2xl font-semibold leading-none tabular-nums">{formatCLP(cobrado)}</span>
            <span className={TEXTO_2}>
              de <span className="font-mono tabular-nums">{formatCLP(cierre.aCobrar)}</span> · {cierre.porPagar} por pagar
            </span>
          </div>
        ) : null}
      </div>

      {cierre.tiempo ? (
        <div className={cn(TARJETA, "flex items-center gap-3 px-3.5 py-3")}>
          <NumParada className="h-10 w-10 rounded-xl">
            <Clock className="h-5 w-5" aria-hidden />
          </NumParada>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[13px] font-semibold text-muted">Tiempo en ruta</span>
            <span className="text-2xl font-extrabold leading-[1.1]">{formatDuracion(cierre.tiempo.segundos)}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            <span className={TEXTO_2}>
              Salida <b className="font-mono text-foreground">{horaCorta(cierre.tiempo.salida)}</b>
            </span>
            <span className={TEXTO_2}>
              Última entrega <b className="font-mono text-foreground">{horaCorta(cierre.tiempo.ultima)}</b>
            </span>
          </span>
        </div>
      ) : null}

      <ListaNoEntregados
        pedidos={cierre.noEntregados}
        cabecera={
          <span className="flex min-w-0 flex-1 items-center gap-3 py-0.5">
            <NumParada className="h-10 w-10 rounded-xl bg-danger shadow-[0_4px_12px_var(--sombra-peligro)]">
              <Undo2 className="h-5 w-5" aria-hidden />
            </NumParada>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-base font-extrabold text-danger">No entregados · {n}</span>
              <span className={TEXTO_2}>Deben devolverse a Starken. Revisa la lista antes de confirmar.</span>
            </span>
          </span>
        }
      />

      <p className="flex items-center gap-2 text-xs font-medium leading-[1.35] text-muted">
        <Lock className="h-4 w-4 shrink-0" aria-hidden />
        Se borran del dispositivo los datos de los clientes de ese día.
      </p>
      {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
    </VentanaHoja>,
    document.body,
  );
}
