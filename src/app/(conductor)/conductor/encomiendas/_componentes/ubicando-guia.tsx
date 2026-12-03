"use client";

// «Ubicando direcciones» / «Corrigiendo con IA» (spec 050, diseño del dueño, V2G9): cuántas van
// con la barra y cuánto falta, las cifras de cómo quedaron («✓ 13 ubicadas», «⚠ 1 …») y la
// lista «En vivo» con la más nueva arriba. Todo viene de use-cargar-lineas.ts (ubicar-carga.ts
// avisa cada dirección). Las direcciones se ven solo aquí, en el teléfono. «Detener ubicación»
// va en el pie (pie-guia.tsx).

import { AlertTriangle, Check, Loader2, MapPinOff, Timer } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { AvisoDireccion, CuentaDirecciones, EstadoDireccion } from "@/lib/encomiendas/local/ubicar-carga";
import { FICHA_SOLIDA, FICHA_SOLIDA_OK } from "./fichas";
import { FILA, LISTA, SECCION, TARJETA, TEXTO_2, TITULO_HOJA } from "./superficies";

/** El estado en palabras, con los nombres del ⚠ de hoy (spec 049: no hay «Aproximada»). */
const TEXTO: Record<EstadoDireccion, string> = {
  buscando: "Buscando…",
  ubicada: "Ubicada",
  solo_calle: "Solo la calle",
  calle_repetida: "Calle repetida",
  sin_ubicar: "Sin ubicar",
};

function IconoEstado({ estado }: { estado: EstadoDireccion }) {
  if (estado === "buscando") return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />;
  if (estado === "ubicada") return <Check className="h-4 w-4 shrink-0 text-ok" />;
  if (estado === "sin_ubicar") return <MapPinOff className="h-4 w-4 shrink-0 text-muted" />;
  return <AlertTriangle className="h-4 w-4 shrink-0 text-brand" />;
}

/** La ficha de los que quedaron con ⚠: con un solo tipo, su nombre; con varios, «por resolver». */
function fichaDudosas(c: CuentaDirecciones): string | null {
  const tipos = (["solo_calle", "calle_repetida", "sin_ubicar"] as const).filter((t) => c[t] > 0);
  const total = tipos.reduce((s, t) => s + c[t], 0);
  if (total === 0) return null;
  return tipos.length === 1 ? `⚠ ${total} ${TEXTO[tipos[0]].toLowerCase()}` : `⚠ ${total} por resolver`;
}

export function UbicandoGuia({
  corrigiendo,
  hechos,
  total,
  quedan,
  enVivo = [],
  cuenta,
}: {
  corrigiendo: boolean;
  hechos: number;
  total: number;
  quedan?: number | null;
  enVivo?: AvisoDireccion[];
  cuenta?: CuentaDirecciones;
}) {
  const avance = total > 0 ? Math.round((hechos / total) * 100) : 0;
  const dudosas = cuenta ? fichaDudosas(cuenta) : null;
  return (
    <>
      <h2 className={TITULO_HOJA}>{corrigiendo ? "Corrigiendo con IA" : "Ubicando direcciones"}</h2>
      <div className={cn(TARJETA, "flex flex-col gap-3")}>
        <div className="flex items-end justify-between gap-3">
          <p className="flex items-baseline">
            <b className="text-[40px] font-extrabold leading-none tabular-nums">{hechos}</b>
            <span className="text-lg font-semibold text-muted">&nbsp;de {total}</span>
          </p>
          {quedan != null && quedan > 0 ? (
            <span className="flex items-center gap-1 text-[13px] font-semibold text-muted">
              <Timer className="h-4 w-4" />
              Quedan ~{quedan} s
            </span>
          ) : null}
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-divider" aria-hidden>
          <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${avance}%` }} />
        </div>
        {cuenta && (cuenta.ubicada > 0 || dudosas) ? (
          <div className="grid grid-cols-2 gap-2">
            <span className={cn(FICHA_SOLIDA_OK, "h-8 justify-center")}>✓ {cuenta.ubicada} {cuenta.ubicada === 1 ? "ubicada" : "ubicadas"}</span>
            {dudosas ? <span className={cn(FICHA_SOLIDA, "h-8 justify-center")}>{dudosas}</span> : null}
          </div>
        ) : null}
      </div>
      {enVivo.length > 0 ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <h3 className={cn(SECCION, "mt-1")}>En vivo</h3>
          <div className="relative min-h-0 flex-1">
            <ul className={cn(LISTA, "h-full overflow-hidden")}>
              {enVivo.map((a) => (
                <li key={a.id} className={FILA}>
                  <IconoEstado estado={a.estado} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.direccion}</span>
                  <span className={cn(TEXTO_2, "shrink-0")}>{TEXTO[a.estado]}</span>
                </li>
              ))}
            </ul>
            <span className="pointer-events-none absolute inset-x-px bottom-px h-12 rounded-b-tarjeta bg-gradient-to-t from-card to-transparent" aria-hidden />
          </div>
        </div>
      ) : null}
    </>
  );
}
