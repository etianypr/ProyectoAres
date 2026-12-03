"use client";

// El pie del paso «Fotos» de Cargar guía y el selector «Foto de la guía · Nómina física» (spec 050,
// diseño del dueño, V2G2–V2G5 y V2G11). Sale de visor-guia.tsx (A7).

import { Camera, ClipboardPaste, Image as ImagenIcono, Loader2, ScanLine, ScanText, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { FotoGuia } from "./fotos-guia";
import type { ModoGuia } from "./visor-guia";

const MODOS: { modo: ModoGuia; nombre: string }[] = [
  { modo: "foto", nombre: "Foto de la guía" },
  { modo: "nomina", nombre: "Nómina física" },
];

/** «Foto de la guía» · «Nómina física», arriba del recuadro (antes eran categorías chicas en el
 *  pie, que se cambiaban deslizando). Siempre las dos (dueño, 2026-11-30): fuera de la app
 *  Android la nómina se ve, apagada. Mientras se lee o se barre no se cambia, pero no se atenúa. */
export function SelectorModo({ modo, onModo, apagado = false }: { modo: ModoGuia; onModo: (modo: ModoGuia) => void; apagado?: boolean }) {
  return (
    // relative z-[1]: por encima de la sombra que rodea el hueco de la cámara en vivo (visor-guia.tsx).
    <div role="radiogroup" aria-label="Tipo de carga" className="relative z-[1] grid shrink-0 grid-cols-2 rounded-full bg-surface p-1">
      {MODOS.map((m) => {
        const elegido = m.modo === modo;
        return (
          <button
            key={m.modo}
            type="button"
            role="radio"
            aria-checked={elegido}
            aria-disabled={apagado}
            onClick={() => !apagado && onModo(m.modo)}
            className={cn(
              "h-10 rounded-full text-sm",
              elegido ? "bg-brand font-bold text-brand-foreground shadow-[0_4px_12px_var(--sombra-marca)]" : "font-semibold text-muted",
            )}
          >
            {m.nombre}
          </button>
        );
      })}
    </div>
  );
}

/** Los botones de los lados del disparador: un cuadrado de 52 con el rótulo debajo. */
const LADO = "flex w-20 flex-col items-center gap-1.5 text-xs font-semibold text-foreground active:scale-[0.96] disabled:opacity-50";
const CUADRO_LADO = "relative flex h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-campo border border-separator bg-card text-brand";

/** El pie del paso 1, como la cámara del teléfono (dueño, 2026-11-15; spec 050): la galería, el
 *  botón redondo (saca la foto o abre el barrido, según el modo elegido arriba) y «Pegar». Con
 *  fotos, «Fotos N» abre la grilla (grilla-fotos.tsx) y «Leer n fotos» toma el lugar de «Pegar»;
 *  al llegar a 6 vuelve «Galería» (apagada) y el disparador queda gris (V2G11). Con el barrido
 *  andando (`barriendo`), el botón redondo es «Terminar» y a la derecha va «Descartar». */
export function PieFotos({
  fotos,
  leyendo,
  lleno,
  modo,
  barriendo = false,
  verFotos = false,
  onVerFotos,
  onTerminar,
  onDescartar,
  onCamara,
  onGaleria,
  onLeer,
  onBarrer,
  onPegar,
}: {
  fotos: FotoGuia[];
  leyendo: boolean;
  lleno: boolean;
  modo: ModoGuia;
  /** El barrido de la nómina está andando. */
  barriendo?: boolean;
  /** La grilla de fotos está a la vista. */
  verFotos?: boolean;
  onVerFotos?: () => void;
  /** «Terminar»: suma lo barrido. */
  onTerminar?: () => void;
  /** «Descartar» lo de esta pasada. */
  onDescartar?: () => void;
  onCamara: () => void;
  onGaleria: () => void;
  onLeer: () => void;
  /** «Nómina física» (barrer la nómina), solo en una APK que lo trae. */
  onBarrer?: () => void;
  onPegar: () => void;
}) {
  const nomina = modo === "nomina";
  const ultima = fotos.at(-1);
  const apagado = !barriendo && (leyendo || (lleno && !nomina) || (nomina && !onBarrer));

  return (
    <div className="grid select-none grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
      {barriendo ? (
        <span />
      ) : ultima && !lleno ? (
        <button type="button" onClick={onVerFotos} aria-label={`Ver las ${fotos.length} fotos`} aria-expanded={verFotos} className={cn(LADO, "relative justify-self-start")}>
          <span className={CUADRO_LADO}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto local del teléfono */}
            <img src={ultima.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
          </span>
          Fotos
          <span className="absolute -top-1 right-2 flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-foreground px-1.5 text-xs font-bold tabular-nums text-white">
            {fotos.length}
          </span>
        </button>
      ) : (
        <button type="button" disabled={leyendo || lleno} onClick={onGaleria} className={cn(LADO, "justify-self-start", lleno && !leyendo && "disabled:opacity-100")}>
          <span className={CUADRO_LADO}>
            <ImagenIcono className="h-5 w-5" />
          </span>
          Galería
        </button>
      )}
      <button
        type="button"
        disabled={apagado}
        onClick={barriendo ? onTerminar : nomina ? onBarrer : onCamara}
        aria-label={barriendo ? "Terminar" : nomina ? "Escanear nómina" : "Tomar foto"}
        className={cn(
          "flex h-[72px] w-[72px] items-center justify-center rounded-full transition-transform active:scale-[0.94]",
          apagado
            ? "bg-separator text-card"
            : "bg-brand text-brand-foreground shadow-[0_0_0_4px_var(--card),0_0_0_6px_var(--brand),0_8px_20px_rgb(196_73_26/0.35)]",
        )}
      >
        {barriendo ? (
          <span className="h-[22px] w-[22px] rounded-[4px] bg-white" />
        ) : nomina ? (
          <ScanLine className="h-7 w-7" />
        ) : (
          <Camera className="h-7 w-7" />
        )}
      </button>
      {barriendo ? (
        <button type="button" onClick={onDescartar} className={cn(LADO, "justify-self-end")}>
          <span className={CUADRO_LADO}>
            <X className="h-5 w-5" />
          </span>
          Descartar
        </button>
      ) : ultima ? (
        <button type="button" disabled={leyendo} onClick={onLeer} className={cn(LADO, "justify-self-end")}>
          <span className={cn(CUADRO_LADO, "border-0 bg-brand text-brand-foreground shadow-[0_4px_12px_var(--sombra-marca)]")}>
            {leyendo ? <Loader2 className="h-5 w-5 animate-spin" /> : <ScanText className="h-5 w-5" />}
          </span>
          Leer {fotos.length === 1 ? "1 foto" : `${fotos.length} fotos`}
        </button>
      ) : (
        <button type="button" disabled={leyendo} onClick={onPegar} className={cn(LADO, "justify-self-end")}>
          <span className={CUADRO_LADO}>
            <ClipboardPaste className="h-5 w-5" />
          </span>
          Pegar
        </button>
      )}
    </div>
  );
}
