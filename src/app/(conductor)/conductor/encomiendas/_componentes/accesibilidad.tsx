"use client";

// Accesibilidad (dueño, 2026-11-14): lo que el conductor deja a su gusto, por
// categoría: las llamadas en altavoz y el narrador (dueño, 2026-12-02: «me gustaría que
// me des a elegir el narrador que va en la aplicación»). Se guarda en el teléfono y no
// es un dato del día (lib/nativo/telefono.ts, lib/nativo/narrador.ts).

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AudioLines, Check, Volume2, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { esApp } from "@/lib/nativo/entorno";
import {
  decirConNarrador,
  elegirVozDelNarrador,
  encenderNarrador,
  narradorEncendido,
  vocesDelNarrador,
  vozDelNarrador,
  type VozNarrador,
} from "@/lib/nativo/narrador";
import { altavozAlLlamar, elegirAltavozAlLlamar } from "@/lib/nativo/telefono";
import { PANTALLA } from "./superficies";
import { BOTON_ICONO } from "./botones";

/** Un interruptor con su nombre. El estado va escrito («Activado» /
 *  «Desactivado»): no depende solo del color. */
function Interruptor({
  icono,
  nombre,
  activado,
  onCambiar,
}: {
  icono: ReactNode;
  nombre: string;
  activado: boolean;
  onCambiar: (activado: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activado}
      onClick={() => onCambiar(!activado)}
      className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left active:bg-background"
    >
      {icono}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-tight">{nombre}</span>
        <span className={cn("block text-xs", activado ? "font-semibold text-brand" : "text-muted")}>{activado ? "Activado" : "Desactivado"}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "flex h-[30px] w-[52px] shrink-0 items-center rounded-full border p-[2px] transition-colors duration-150",
          activado ? "border-brand bg-brand" : "border-separator bg-background",
        )}
      >
        <span className={cn("h-6 w-6 rounded-full bg-card shadow-float transition-transform duration-150", activado && "translate-x-[22px]")} />
      </span>
    </button>
  );
}

/** Lo que se oye al elegir una voz: una parada inventada. */
const MUESTRA = "Avenida Santa María 2350 para Camila Rojas.";

/** «es-US» → «Español (Estados Unidos)»; con varias del mismo idioma, «· voz 2». */
function nombresDeVoces(voces: VozNarrador[]): string[] {
  let idiomas: Intl.DisplayNames | null = null;
  try {
    idiomas = new Intl.DisplayNames(["es"], { type: "language" });
  } catch {
    // Sin Intl.DisplayNames queda la etiqueta del idioma tal cual.
  }
  const nombre = (v: VozNarrador) => {
    const n = idiomas?.of(v.idioma.replace("_", "-")) ?? v.idioma;
    return n.charAt(0).toUpperCase() + n.slice(1);
  };
  const vistos = new Map<string, number>();
  return voces.map((v) => {
    const base = nombre(v);
    const iguales = voces.filter((x) => nombre(x) === base).length;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return iguales > 1 ? `${base} · voz ${n}` : base;
  });
}

function AjustesNarrador() {
  const [encendido, setEncendido] = useState(narradorEncendido);
  // undefined = buscando; null = sin narrador aquí (APK anterior a la 1.18.0 o sin voz).
  const [voces, setVoces] = useState<VozNarrador[] | null | undefined>(undefined);
  const [elegida, setElegida] = useState(vozDelNarrador);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;
    void vocesDelNarrador().then((v) => {
      if (vigente) setVoces(v);
    });
    return () => {
      vigente = false;
    };
  }, []);

  const actual = voces?.find((v) => v.id === elegida)?.id ?? voces?.[0]?.id ?? null;
  const nombres = voces ? nombresDeVoces(voces) : [];
  const estado =
    voces === undefined
      ? "Buscando voces…"
      : voces === null
        ? esApp()
          ? "Necesita la APK 1.18.0"
          : "Este navegador no tiene voz"
        : voces.length === 0
          ? "Sin voces en español instaladas"
          : null;

  return (
    <>
      <h3 className="px-1 pb-2 pt-5 text-xs font-medium text-muted">Narrador</h3>
      <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
        <Interruptor
          icono={<AudioLines className="h-5 w-5 shrink-0 text-brand" />}
          nombre="Leer siguiente parada"
          activado={encendido}
          onCambiar={(activado) => {
            encenderNarrador(activado);
            setEncendido(activado);
          }}
        />
      </div>
      {encendido ? (
        <>
          <h3 className="px-1 pb-2 pt-5 text-xs font-medium text-muted">Voz del narrador</h3>
          {estado ? (
            <p className="rounded-2xl bg-card px-3.5 py-3 text-sm text-muted shadow-soft">{estado}</p>
          ) : (
            <ul role="radiogroup" aria-label="Voz del narrador" className="overflow-hidden rounded-2xl bg-card shadow-soft">
              {voces!.map((v, i) => {
                const marcada = v.id === actual;
                return (
                  <li key={v.id} className="border-t border-divider first:border-t-0">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={marcada}
                      onClick={() => {
                        elegirVozDelNarrador(v.id);
                        setElegida(v.id);
                        // Al elegirla se oye, con una parada inventada.
                        void decirConNarrador(MUESTRA, v.id).then((ok) => setFallo(!ok));
                      }}
                      className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left active:bg-background"
                    >
                      <span className="min-w-0 flex-1 text-[15px] font-medium leading-tight">{nombres[i]}</span>
                      {marcada ? <Check className="h-5 w-5 shrink-0 text-brand" strokeWidth={2.6} /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {fallo ? <p className="px-1 pt-2 text-xs text-danger">No se pudo usar esa voz.</p> : null}
        </>
      ) : null}
    </>
  );
}

export function Accesibilidad({ onCerrar }: { onCerrar: () => void }) {
  const [altavoz, setAltavoz] = useState(altavozAlLlamar);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`${PANTALLA} z-ventana`}
      role="dialog"
      aria-modal="true"
      aria-label="Accesibilidad"
    >
      <div className="flex items-center gap-2 px-4 pb-3">
        <h2 className="min-w-0 flex-1 text-lg font-semibold">Accesibilidad</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className={BOTON_ICONO}>
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <h3 className="px-1 pb-2 text-xs font-medium text-muted">Llamadas</h3>
        <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
          <Interruptor
            icono={<Volume2 className="h-5 w-5 shrink-0 text-brand" />}
            nombre="Altavoz"
            activado={altavoz}
            onCambiar={(activado) => {
              elegirAltavozAlLlamar(activado);
              setAltavoz(activado);
            }}
          />
        </div>
        <AjustesNarrador />
      </div>
    </div>,
    document.body,
  );
}
