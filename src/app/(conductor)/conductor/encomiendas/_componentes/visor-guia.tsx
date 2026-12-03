"use client";

// Paso 1 de «Cargar la guía», «Como el papel» (dueño, 2026-11-13, maqueta B): un
// recuadro con el marco de la hoja y, en el pie, como la cámara del teléfono (dueño,
// 2026-11-15): las categorías «Foto» y «Nóminas físicas» se cambian deslizando, el botón
// redondo dispara la que está elegida, la galería queda a su izquierda y «Pegar» a su
// derecha.
//
// El recuadro no cambia de tamaño al sacar fotos (dueño, 2026-11-15: «se achica el
// espacio de la cámara haciendo que la referencia sea incorrecta»): no hay tira de
// miniaturas ni botón ancho. Las fotos sacadas se ven al tocar el recuadro de la galería,
// y «Leer direcciones» toma el lugar de «Pegar».
//
// La nómina se barre en este mismo recuadro (dueño, 2026-11-15: lo de «Foto» llevado a
// «Nóminas físicas», solo la pantalla): con el barrido andando, adentro van lo que falta
// confirmar y el resumen (camara-barrido.tsx), el botón redondo es «Terminar» y a su
// derecha va «Descartar». La lectura es la de siempre (use-barrido-nomina.ts).
//
// En la APK el recuadro es la cámara en vivo (`vivo`, use-visor-vivo.ts; dueño,
// 2026-11-15): un hueco transparente por el que se ve la cámara de ARES, que queda
// debajo de la pantalla, y el botón redondo saca la foto sin salir de la app. Sin ella
// (navegador, APK anterior, sin permiso, o elegido en Diagnóstico), el recuadro y el
// botón abren la cámara del sistema (`capture=environment`), de a una foto, y adentro
// se ve la última foto tomada.

import { Camera, Flashlight, FlashlightOff, Loader2, ScanLine } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { MAX_FOTOS_GUIA } from "@/lib/encomiendas/lectura/contrato";
import type { AvanceLectura } from "@/lib/encomiendas/local/lectura-cliente";
import { FaltanBarrido, LinternaBarrido, ResumenBarrido, type VistaBarrido } from "./camara-barrido";
import type { FotoGuia } from "./fotos-guia";
import { GrillaFotos } from "./grilla-fotos";

const ESQUINA = "pointer-events-none absolute z-[1] h-9 w-9 border-white/85";

/** Las cuatro esquinas del marco de la hoja (spec 050: eran dos). */
function Esquinas() {
  return (
    <>
      <span className={cn(ESQUINA, "left-3.5 top-3.5 rounded-tl-[10px] border-l-[3px] border-t-[3px]")} />
      <span className={cn(ESQUINA, "right-3.5 top-3.5 rounded-tr-[10px] border-r-[3px] border-t-[3px]")} />
      <span className={cn(ESQUINA, "bottom-3.5 left-3.5 rounded-bl-[10px] border-b-[3px] border-l-[3px]")} />
      <span className={cn(ESQUINA, "bottom-3.5 right-3.5 rounded-br-[10px] border-b-[3px] border-r-[3px]")} />
    </>
  );
}

/** Qué dispara el botón redondo: una foto de la guía o el barrido de la nómina. */
export type ModoGuia = "foto" | "nomina";

/** La cámara en vivo del recuadro (use-visor-vivo.ts): si está sacando una foto, y su
 *  linterna. */
type VisorVivo = {
  sacando: boolean;
  conLinterna: boolean;
  linterna: boolean;
  alternarLinterna: () => void;
};

/** Lo que dice el recuadro vacío (V2G2): qué encuadrar. Sobre la cámara en vivo también. */
function Pista({ nomina, sinBarrido }: { nomina: boolean; sinBarrido: boolean }) {
  return (
    <span className="pointer-events-none relative z-[1] flex max-w-[220px] flex-col items-center gap-2.5 text-center text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.45)]">
      {nomina ? <ScanLine className="h-8 w-8 opacity-75" /> : <Camera className="h-8 w-8 opacity-75" />}
      <span className="text-base font-bold">{nomina && sinBarrido ? "Solo en la app Android" : nomina ? "Encuadra la nómina" : "Encuadra la guía completa"}</span>
      <span className="text-[13px] font-medium leading-[1.4] opacity-70">
        {nomina && sinBarrido ? "Escanear la nómina usa la cámara de la app" : "Que se vean las 4 esquinas de la hoja y la letra se lea nítida"}
      </span>
    </span>
  );
}

/** «Foto 3 de 6» (V2G3). */
function FichaFoto({ n }: { n: number }) {
  return (
    <span className="absolute left-1/2 top-3.5 z-[2] -translate-x-1/2 rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold text-white">
      Foto {n} de {MAX_FOTOS_GUIA}
    </span>
  );
}

/** La linterna (V2G2): siempre a la vista; apagada si este teléfono o esta cámara no la tienen. */
function Linterna({ vivo }: { vivo?: VisorVivo }) {
  const hay = Boolean(vivo?.conLinterna);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        vivo?.alternarLinterna();
      }}
      disabled={!hay}
      aria-label={!hay ? "Linterna no disponible" : vivo?.linterna ? "Apagar linterna" : "Encender linterna"}
      aria-pressed={hay ? vivo?.linterna : undefined}
      className="absolute right-3 top-[60px] z-[2] flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white disabled:opacity-40"
    >
      {vivo?.linterna ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />}
    </button>
  );
}

/** «Leyendo la guía» (V2G4): las líneas que ya salieron, la barra y la foto que va. */
function Leyendo({ avance }: { avance: AvanceLectura | null }) {
  const de = avance?.de ?? 1;
  const foto = avance?.foto ?? 1;
  return (
    <span className="absolute inset-0 z-[3] flex flex-col items-center justify-center gap-3.5 bg-foreground/80 p-6 text-center text-white">
      <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
      <span className="text-base font-bold">Leyendo direcciones…</span>
      <span>
        <b className="text-[40px] font-extrabold leading-none tabular-nums">{avance?.lineas ?? 0}</b>
        <span className="text-base font-medium opacity-75"> {avance?.lineas === 1 ? "línea leída" : "líneas leídas"}</span>
      </span>
      <span className="h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-white/20" aria-hidden>
        <span className="block h-full rounded-full bg-brand transition-[width]" style={{ width: `${Math.round((foto / de) * 100)}%` }} />
      </span>
      <span className="text-[13px] font-medium opacity-70">
        Foto {foto} de {de}
      </span>
    </span>
  );
}

export function VisorGuia({
  fotos,
  leyendo,
  avance = null,
  lleno,
  grilla = false,
  nomina = false,
  sinBarrido = false,
  vivo,
  barrido,
  recuadro,
  paneles,
  onCamara,
  onQuitar,
  onAgregar,
}: {
  fotos: FotoGuia[];
  leyendo: boolean;
  /** Cuánto lleva la lectura de las fotos (V2G4). */
  avance?: AvanceLectura | null;
  lleno: boolean;
  /** Las fotos en grilla en vez del visor (V2G11, V2G12). */
  grilla?: boolean;
  /** Está elegida «Nómina física»: el recuadro abre el barrido (`onCamara`). */
  nomina?: boolean;
  /** El barrido de la nómina necesita la cámara de la app Android: fuera de ella, «Nómina
   *  física» se ve (diseño del dueño) pero no se puede escanear. */
  sinBarrido?: boolean;
  /** La cámara está prendida: el recuadro es un hueco y no dispara al tocarlo. */
  vivo?: VisorVivo;
  /** El barrido de la nómina está andando: lo que lleva leído (null mientras prende la
   *  cámara) y si hay linterna. El recuadro es el mismo hueco. */
  barrido?: { vista: VistaBarrido | null; conLinterna: boolean };
  /** El hueco de la cámara: la foto se recorta a él. */
  recuadro?: React.Ref<HTMLDivElement>;
  /** Lo que tapa el hueco al barrer, arriba («Faltan … por confirmar») y abajo (el resumen):
   *  entre medio van las flechas a lo que falta (spec 036, use-zona-libre.ts). */
  paneles?: { arriba: React.Ref<HTMLDivElement>; abajo: React.Ref<HTMLDivElement> };
  onCamara: () => void;
  /** Quitar una foto de la grilla. */
  onQuitar: (id: string) => void;
  /** Un lugar libre de la grilla: vuelve al visor para sacar otra. */
  onAgregar?: () => void;
}) {
  const ultima = fotos.at(-1);
  if (grilla && fotos.length > 0 && !barrido) {
    return <GrillaFotos fotos={fotos} leyendo={leyendo} onQuitar={onQuitar} onAgregar={onAgregar ?? onCamara} />;
  }
  return (
    <div className="flex flex-1 flex-col">
      {vivo || barrido ? (
        // La sombra ancha pinta el fondo alrededor del hueco redondeado (la corta la
        // zona con scroll de la ventana); adentro no hay nada: se ve la cámara.
        <div
          ref={recuadro}
          aria-label={nomina ? "Cámara: nómina física" : "Cámara: guía de despacho"}
          className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden rounded-[20px] shadow-[0_0_0_9999px_var(--background)]"
        >
          {barrido ? (
            <>
              {/* La línea que barre la nómina (V2G5). */}
              <span className="pointer-events-none absolute inset-x-[22px] top-1/2 h-[3px] bg-brand shadow-[0_0_12px_var(--brand)]" aria-hidden />
              {barrido.vista && barrido.vista.faltan.length > 0 ? (
                <div ref={paneles?.arriba} role="status" className="absolute inset-x-0 top-0 bg-black/60 px-3.5 py-3 pr-14 text-white">
                  <FaltanBarrido faltan={barrido.vista.faltan} />
                </div>
              ) : null}
              {/* La linterna se queda aunque el diseño no la trae: de noche sin ella no se lee. */}
              {barrido.conLinterna ? <LinternaBarrido className="absolute right-2 top-2 z-[2] rounded-full bg-black/45 text-white" /> : null}
              <div ref={paneles?.abajo} className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-black/60 px-3.5 pb-3.5 pt-3 text-white">
                {barrido.vista ? (
                  <ResumenBarrido vista={barrido.vista} sobreCamara />
                ) : (
                  <p className="flex items-center gap-2 text-xs">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Iniciando cámara…
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <Esquinas />
              {ultima ? <FichaFoto n={fotos.length} /> : <Pista nomina={nomina} sinBarrido={sinBarrido} />}
              <Linterna vivo={vivo} />
              {leyendo ? <Leyendo avance={avance} /> : null}
            </>
          )}
          {vivo?.sacando ? <span className="absolute inset-0 rounded-[20px] bg-white/60" /> : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={onCamara}
          disabled={leyendo || (lleno && !nomina) || (nomina && sinBarrido)}
          aria-label={nomina ? "Escanear nómina" : ultima ? `Tomar otra foto (${fotos.length} tomadas)` : "Tomar foto"}
          className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-foreground text-background disabled:cursor-default"
        >
          {ultima ? (
            <>
              {/* La última foto, metida en el marco y apenas girada (V2G3); leyendo, queda
                  debajo del velo y ocupa el recuadro (V2G4). */}
              {/* eslint-disable-next-line @next/next/no-img-element -- foto local del teléfono */}
              <img
                src={ultima.url}
                alt={`Foto ${fotos.length} de la guía`}
                className={cn(
                  "absolute left-[26px] right-[26px] w-[calc(100%-52px)] rotate-[-1.2deg] rounded-[4px] object-cover",
                  leyendo ? "top-[26px] h-[calc(100%-52px)]" : "bottom-[26px] top-14 h-[calc(100%-82px)]",
                )}
              />
              {leyendo ? null : <FichaFoto n={fotos.length} />}
            </>
          ) : !leyendo ? (
            <Pista nomina={nomina} sinBarrido={sinBarrido} />
          ) : null}
          {leyendo ? null : <Esquinas />}
          {/* Sin la linterna: sin cámara en vivo nunca está disponible, y un botón dentro de este
              botón no es válido (revisión 2026-12-01). */}
          {leyendo ? <Leyendo avance={avance} /> : null}
        </button>
      )}
    </div>
  );
}
