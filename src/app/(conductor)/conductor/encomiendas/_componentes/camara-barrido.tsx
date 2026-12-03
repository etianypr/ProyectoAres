"use client";

// Lo que se ve al barrer la nómina (hook use-barrido-nomina): si está leyendo, cuántas OF
// van confirmadas y la última, con su dirección (dueño, 2026-11-11: «necesito feedback
// de qué lee»). Los recuadros sobre el texto no van aquí: los dibuja Android
// (MarcasEscaner.java), porque cada redibujo de la WebView con la cámara encendida
// traba la pantalla.
//
// Spec 034 (dueño, 2026-11-15): arriba, las OF que falta confirmar (una lista abierta
// tapaba la cámara y se quitó), sin consejos; y «Terminar» con encargos a medias pregunta
// antes de salir.
//
// Son tres piezas (`FaltanBarrido`, `ResumenBarrido`, `LinternaBarrido`) que se dibujan en
// dos lugares: dentro del recuadro de «Cargar la guía» (visor-guia.tsx; dueño, 2026-11-15:
// el barrido va en la misma pantalla que las fotos) y en `CamaraBarrido`, la capa a
// pantalla completa que queda para Diagnóstico → «Probar barrido de nómina».

import { useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, Circle, Flashlight, FlashlightOff, Loader2, X } from "lucide-react";
import type { LineaNomina } from "@/lib/encomiendas/lectura/barrido-nomina";
import { formatoOf } from "@/lib/encomiendas/paquete";
import { cn } from "@/lib/comun/utils";
import { linternaViva } from "@/lib/nativo/escaner-vivo";
import { FranjaConfirmar } from "./franja-confirmar";

export type EstadoBarrido = "sinTexto" | "sinBloques" | "leyendo";

const ESTADOS: Record<EstadoBarrido, string> = {
  sinTexto: "No se detecta texto",
  sinBloques: "Texto detectado, sin OF",
  leyendo: "Leyendo nómina",
};

/** Cuántas OF por confirmar caben arriba sin tapar la cámara. */
const FALTAN_A_LA_VISTA = 6;

export type VistaBarrido = {
  estado: EstadoBarrido;
  /** Leídas: el número firme y con su dirección. */
  firmes: number;
  porConfirmar: number;
  /** El TOTAL BULTOS del pie de la boleta, leído (spec 036); null si todavía no. */
  total: number | null;
  /** Los bultos de las OF leídas: lo que se compara con el total (dueño, 2026-11-16). */
  bultos: number;
  ultima: Pick<LineaNomina, "of" | "destino"> | null;
  /** Las OF leídas: sus encargos van en verde y con ✓ sobre la cámara. */
  confirmadas: Set<string>;
  /** Cada número leído → la OF que quedó (resultadoNomina). */
  deLectura: Record<string, string>;
  /** Las OF que hay que volver a pasar: el número sin firmar o el encargo a medias (sin
   *  su dirección o visto una vez), en el orden de la nómina. */
  faltan: string[];
  /** Cuántas quedaron a medias. */
  aMedias: number;
};

/** «Faltan N por confirmar» y las OF (V2G5, spec 050). Va sobre un fondo oscuro (la cámara):
 *  el naranja claro se lee ahí; el de marca, no. */
export function FaltanBarrido({ faltan }: { faltan: string[] }) {
  if (faltan.length === 0) return null;
  const vistas = faltan.slice(0, FALTAN_A_LA_VISTA).map(formatoOf);
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#ff8a5c]">
        <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
        Faltan {faltan.length} por confirmar
      </p>
      <p className="font-mono text-xs tabular-nums opacity-90">
        {vistas.join(" · ")}
        {faltan.length > FALTAN_A_LA_VISTA ? ` · +${faltan.length - FALTAN_A_LA_VISTA}` : ""}
      </p>
    </div>
  );
}

/** El estado, los bultos leídos (el número grande, contra el total de la boleta), los
 *  conteos y la última OF confirmada. `sobreCamara`: en pocas líneas y con letra clara,
 *  para la franja de abajo del recuadro; si no, la tarjeta de siempre.
 *
 *  Spec 036 (dueño, 2026-11-16): «en la boleta el total no es total de OF sino de bultos;
 *  si el número del barrido concuerda con la boleta, se leyó todo». Con todo leído y nada
 *  por confirmar va con ✓ (no solo el color). */
export function ResumenBarrido({ vista, sobreCamara = false }: { vista: VistaBarrido; sobreCamara?: boolean }) {
  const completa = vista.total != null && vista.bultos === vista.total && vista.porConfirmar === 0 && vista.faltan.length === 0;
  const plural = (n: number) => (n === 1 ? "bulto" : "bultos");
  const deTotal = vista.total != null ? `de ${vista.total} ${plural(vista.total)}` : plural(vista.bultos);
  const conteos = (
    <>
      {deTotal} · {vista.firmes} OF · {vista.porConfirmar} por confirmar
      {vista.aMedias > 0 ? ` · ${vista.aMedias} sin completar` : ""}
    </>
  );
  const estado = (
    <span className="inline-flex items-center gap-1">
      {vista.estado === "leyendo" ? (
        <Circle aria-hidden className="h-2.5 w-2.5 shrink-0 fill-current" />
      ) : (
        <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0" />
      )}
      {ESTADOS[vista.estado]}
    </span>
  );
  if (sobreCamara) {
    // V2G5 (spec 050): el número grande con «de 18 bultos · 11 OF», la barra contra el total de
    // la boleta (sin total, sin barra) y la última confirmada. «Leyendo» no se dice: se ve.
    return (
      <>
        {vista.estado !== "leyendo" ? <p className="text-xs font-semibold text-[#ff8a5c]">{estado}</p> : null}
        <p className="text-sm font-medium">
          {completa ? <Check aria-label="Completa" strokeWidth={3} className="mr-1 inline h-5 w-5 align-[-3px]" /> : null}
          <b className="text-[28px] font-extrabold leading-none tabular-nums">{vista.bultos}</b> {deTotal} · {vista.firmes} OF
        </p>
        {vista.total != null && vista.total > 0 ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-white/20" aria-hidden>
            <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round((vista.bultos / vista.total) * 100))}%` }} />
          </div>
        ) : null}
        {vista.ultima ? (
          <p className="truncate text-xs font-medium opacity-85">
            Última confirmada: <b className="font-mono tabular-nums">{formatoOf(vista.ultima.of)}</b> · {vista.ultima.destino ?? "sin dirección"}
          </p>
        ) : null}
      </>
    );
  }
  return (
    <>
      <p className={vista.estado === "leyendo" ? "text-sm font-semibold" : "text-sm font-semibold text-warn"}>{estado}</p>
      <p>
        {completa ? <Check aria-label="Completa" strokeWidth={3} className="mr-1.5 inline h-6 w-6 align-[-3px] text-ok" /> : null}
        <span className="text-3xl font-bold tabular-nums">{vista.bultos}</span>
        <span className="ml-2 text-sm text-muted">{conteos}</span>
      </p>
      <div className="rounded-xl border border-separator px-3 py-2">
        <p className="text-xs text-muted">Última OF confirmada</p>
        {vista.ultima ? (
          <>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatoOf(vista.ultima.of)}</p>
            <p className="text-sm">{vista.ultima.destino ?? "sin dirección"}</p>
          </>
        ) : (
          <p className="text-sm text-muted">Ninguna aún</p>
        )}
      </div>
    </>
  );
}

/** La linterna del barrido. Se monta con la cámara: al apagarla, la linterna se apaga con ella. */
export function LinternaBarrido({ className }: { className?: string }) {
  const [linterna, setLinterna] = useState(false);
  return (
    <button
      type="button"
      aria-label={linterna ? "Apagar linterna" : "Encender linterna"}
      aria-pressed={linterna}
      onClick={() => {
        const prender = !linterna;
        void linternaViva(prender).then((ok) => ok && setLinterna(prender));
      }}
      className={cn("flex h-11 w-11 items-center justify-center", className)}
    >
      {linterna ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />}
    </button>
  );
}

/** La capa a pantalla completa sobre la cámara: Diagnóstico → «Probar barrido de nómina». */
export function CamaraBarrido({
  vista,
  conLinterna,
  onDetener,
  onCerrar = onDetener,
  pregunta,
  espacio,
}: {
  /** null mientras prende la cámara. */
  vista: VistaBarrido | null;
  conLinterna: boolean;
  /** «Terminar»: suma lo barrido. */
  onDetener: () => void;
  /** La ✕ (spec 033). */
  onCerrar?: () => void;
  /** Una pregunta en el lugar de «Terminar». */
  pregunta?: React.ReactNode;
  /** Lo que se ve de la cámara entre la barra de arriba y la tarjeta de abajo: ahí van las
   *  flechas a lo que falta (spec 036, use-zona-libre.ts). */
  espacio?: React.Ref<HTMLDivElement>;
}) {
  const [preguntaMedias, setPreguntaMedias] = useState(false);
  const aMedias = vista?.aMedias ?? 0;
  const faltan = vista?.faltan ?? [];

  return createPortal(
    <div className="capa-camara fixed inset-0 z-ventana flex flex-col">
      <div className="flex items-center gap-2 bg-black/60 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <p className="flex-1 text-sm font-semibold">Escaneo de nómina</p>
        {conLinterna ? <LinternaBarrido /> : null}
        <button type="button" onClick={onCerrar} aria-label="Detener" className="flex h-11 w-11 items-center justify-center">
          <X className="h-5 w-5" />
        </button>
      </div>
      {faltan.length > 0 ? (
        <div role="status" className="bg-black/60 px-4 pb-2 text-white">
          <FaltanBarrido faltan={faltan} />
        </div>
      ) : null}
      <div ref={espacio} className="flex-1" />
      <div className="space-y-2 bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {vista ? (
          <ResumenBarrido vista={vista} />
        ) : (
          <p className="flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Iniciando cámara…
          </p>
        )}
        {pregunta ??
          (preguntaMedias ? (
            <FranjaConfirmar
              texto={`${aMedias} sin completar: se agregan sin dirección para completarlas`}
              si="Terminar ahora"
              no="Seguir escaneando"
              onSi={() => {
                setPreguntaMedias(false);
                onDetener();
              }}
              onNo={() => setPreguntaMedias(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => (aMedias > 0 ? setPreguntaMedias(true) : onDetener())}
              className="flex h-12 w-full items-center justify-center rounded-full bg-brand text-sm font-semibold text-brand-foreground"
            >
              Terminar
            </button>
          ))}
      </div>
    </div>,
    document.body,
  );
}
