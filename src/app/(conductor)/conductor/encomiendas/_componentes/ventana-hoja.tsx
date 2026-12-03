"use client";

// La ventana que es hoja alta (spec 050, diseño del dueño): Cargar guía, Cerrar día y
// los formularios suben como la hoja del día en su altura más alta, dejando ver 68 px de
// mapa arriba, en vez de tapar la pantalla entera. Arriba, en blanco, el tirador, el
// título con sus botones (Ayuda, cerrar) y los pasos; el contenido va sobre crema y el
// pie, en blanco.
//
// Lleva siempre `capa-camara`: con una cámara prendida (la foto de la guía, el barrido de
// la nómina) lo que no la lleva queda oculto, y esta ventana no puede desaparecer aunque
// la cámara quede a medio prender. `transparente` quita el fondo del contenido para que
// se vea la cámara, que va debajo de la página; la franja de arriba se oscurece, porque
// el mapa no está.

import { cn } from "@/lib/comun/utils";
import { MAPA_SOBRE_ALTA } from "../_hooks/alturas-hoja";
import { TIRADOR } from "./superficies";

/** El título chico de la ventana («Cargar guía»): el grande va en el contenido. */
export const TITULO_VENTANA = "min-w-0 flex-1 text-[15px] font-semibold text-muted";

export function VentanaHoja({
  etiqueta,
  cabecera,
  pasos,
  pie,
  transparente = false,
  completa = false,
  capa = "z-pantalla",
  className,
  children,
}: {
  /** Lo que lee el lector de pantalla del diálogo. */
  etiqueta: string;
  /** La fila de arriba: el título y sus botones. */
  cabecera: React.ReactNode;
  /** Bajo la cabecera, en blanco: los pasos de Cargar guía. */
  pasos?: React.ReactNode;
  /** El pie blanco con la acción del paso. */
  pie?: React.ReactNode;
  /** Sin fondo en el contenido: se ve la cámara de abajo. */
  transparente?: boolean;
  /** Toda la altura, sin la franja de mapa ni el tirador: la cámara de la nómina necesita el
   *  recuadro entero (spec 050, terreno 2026-12-01). */
  completa?: boolean;
  /** La capa con nombre (globals.css). */
  capa?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("capa-camara fixed inset-0 flex flex-col", capa)} role="dialog" aria-modal="true" aria-label={etiqueta}>
      {/* La franja de mapa: se ve, pero no se toca mientras la ventana está abierta. */}
      {/* Con la cámara se ve la cámara también aquí (nota del dueño en V2G5). */}
      {completa ? null : <div className="shrink-0" style={{ height: MAPA_SOBRE_ALTA }} aria-hidden />}
      {/* Sube desde abajo como la hoja del día (antes aparecía con un fundido; dueño 2026-12-01). */}
      <div className={cn("flex min-h-0 flex-1 flex-col overflow-hidden", !completa && "animate-sube-hoja rounded-t-hoja shadow-[0_-8px_30px_rgb(var(--shadow-ink)/0.14)]")}>
        <div className={cn("shrink-0 bg-card shadow-[0_1px_0_var(--divider)]", completa && "pt-[max(0.75rem,env(safe-area-inset-top))]")}>
          {completa ? null : (
            <div className="flex justify-center pb-1 pt-2.5" aria-hidden>
              <span className={TIRADOR} />
            </div>
          )}
          <header className="flex items-center gap-1 pb-2 pl-4 pr-2 pt-1">{cabecera}</header>
          {pasos}
        </div>
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4",
            pasos ? "pt-4" : "pt-1",
            !transparente && "bg-background",
            className,
          )}
        >
          {children}
        </div>
        {pie ? (
          <footer className="flex shrink-0 flex-col gap-2 bg-card px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-1px_0_var(--divider),0_-8px_24px_rgb(var(--shadow-ink)/0.06)]">
            {pie}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
