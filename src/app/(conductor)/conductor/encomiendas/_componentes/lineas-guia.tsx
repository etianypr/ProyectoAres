"use client";

// Las líneas leídas de la guía (revision-guia.tsx). Spec 050 (diseño del dueño, V2G7 y V2G8):
//   · la lista (V2G8): las con ⚠ van primero, marcadas y cerradas, y cada OF se abre aparte
//     (nota del dueño: «no debería expandirse automáticamente»); las demás, OF, dirección y
//     teléfono en una fila;
//   · de a una (V2G7, `TarjetaLinea`): la que toca en una tarjeta con su motivo, sus campos y
//     el teléfono del receptor con «Llamar» para resolverla antes de crear (AGENTS.md, paso 2).
// Lo que hay que mirar: sin OF o sin destino (frena «Crear»), la OF dudosa del barrido de la
// nómina (dueño, 2026-11-11) y el destino sin número (spec 050), que se confirman con el papel.

import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { BotonTelefono, CampoTelefono } from "./campo-telefono";
import { cn } from "@/lib/comun/utils";
import { Campo } from "@/components/ui/campo";
import { normalizarTelefono } from "@/lib/comun/telefono";
import type { LineaGuia } from "@/lib/encomiendas/lectura/guia";
import { formatoOf, ofValida } from "@/lib/encomiendas/paquete";
import { confirmacion, destinoIncompleto, lineaConProblema, lineaMala, lineaPorConfirmar, motivoLinea } from "@/lib/encomiendas/lectura/revisar-lineas";
import { BOTON_MARCA, BOTON_PRINCIPAL, BOTON_TEXTO, CHICO } from "./botones";
import { FICHA_SOLIDA } from "./fichas";
import { FILA_DESTACADA, LISTA, TEXTO_2 } from "./superficies";

// Las reglas viven en lib (puras, con pruebas); se reexportan para quien ya las usaba de aquí.
export { confirmacion, destinoIncompleto, lineaConProblema, lineaMala, lineaPorConfirmar, motivoLinea } from "@/lib/encomiendas/lectura/revisar-lineas";

/** La OF leída con lo que no es dígito marcado: en Plex Mono la O y el 0 casi no se
 *  distinguen (visto en Chrome, 2026-11-14). */
export function OfMarcada({ of }: { of: string }) {
  return (
    <span className="font-mono text-sm font-normal text-foreground" aria-label={`Se leyó ${of}`}>
      {[...of].map((c, i) =>
        /\d/.test(c) ? (
          c
        ) : (
          <mark key={i} className="rounded-[3px] bg-brand px-0.5 font-bold text-brand-foreground">
            {c}
          </mark>
        ),
      )}
    </span>
  );
}

/** El campo de 48 del diseño (V2G7/V2G8). */
const CAMPO_48 = "min-h-12 py-1";
/** El campo que hay que corregir: borde y barra de marca (no ámbar). */
const CAMPO_A_CORREGIR = "border-brand shadow-[inset_3px_0_0_var(--brand)] [&_label]:text-brand";

/** OF y destino de una línea, editables; con `telefono`, también el del receptor. */
export function CamposLinea({
  linea,
  onCambiar,
  telefono = false,
}: {
  linea: LineaGuia;
  onCambiar: (cambio: Partial<LineaGuia>) => void;
  /** El botón del teléfono junto al destino (la tarjeta de a una, V2G7). */
  telefono?: boolean;
}) {
  const of = ofValida(linea.of);
  // Mientras se escribe, el campo muestra lo escrito tal cual: darle formato en
  // cada tecla («123 456 789») mandaba el cursor al final y no dejaba borrar un
  // dígito del medio (terreno 2026-11-14). El formato vuelve al salir del campo.
  const [escrita, setEscrita] = useState<string | null>(null);
  /** El teléfono se abre con el botón; con uno ya anotado, de entrada. */
  const [conTelefono, setConTelefono] = useState(() => (linea.telefono ?? "").trim() !== "");
  return (
    <>
      <Campo
        etiqueta="OF"
        inputMode="numeric"
        value={escrita !== null && escrita === linea.of ? escrita : of ? formatoOf(of) : linea.of}
        onChange={(e) => {
          setEscrita(e.target.value);
          onCambiar({ of: e.target.value });
        }}
        onBlur={() => setEscrita(null)}
        cajaClassName={cn(CAMPO_48, !of && CAMPO_A_CORREGIR)}
        className="font-mono text-[15px] font-semibold tabular-nums"
      />
      <div className="flex items-stretch gap-2">
        <Campo
          etiqueta="Destino"
          value={linea.destino}
          onChange={(e) => onCambiar({ destino: e.target.value })}
          cajaClassName={cn(CAMPO_48, "min-w-0 flex-1", (!linea.destino.trim() || destinoIncompleto(linea)) && CAMPO_A_CORREGIR)}
        />
        {telefono ? <BotonTelefono abierto={conTelefono} onClick={() => setConTelefono((a) => !a)} /> : null}
      </div>
      {telefono && conTelefono ? <CampoTelefono valor={linea.telefono ?? ""} onCambiar={(t) => onCambiar({ telefono: t })} /> : null}
    </>
  );
}

/** Quitar · Confirmar de una línea abierta. */
function AccionesLinea({ linea, onQuitar, onConfirmar }: { linea: LineaGuia; onQuitar: () => void; onConfirmar: () => void }) {
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-2 pt-0.5">
      <button type="button" onClick={onQuitar} className={cn(BOTON_MARCA, CHICO)}>
        <Trash2 className="h-4 w-4" />
        Quitar
      </button>
      <button type="button" disabled={lineaMala(linea)} onClick={onConfirmar} className={cn(BOTON_PRINCIPAL, CHICO)}>
        <Check className="h-4 w-4" />
        Confirmar
      </button>
    </div>
  );
}

/** La línea con ⚠ de a una (V2G7): su motivo con la OF marcada, los campos y el teléfono. */
export function TarjetaLinea({
  linea,
  onCambiar,
  onQuitar,
  onConfirmar,
}: {
  linea: LineaGuia;
  onCambiar: (cambio: Partial<LineaGuia>) => void;
  onQuitar: () => void;
  onConfirmar: () => void;
}) {
  const motivo = motivoLinea(linea);
  return (
    <div className="flex flex-col gap-2.5 rounded-tarjeta bg-card p-3.5 shadow-[0_0_0_1.5px_var(--brand),0_8px_24px_rgb(196_73_26/0.14)]">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-[13px] font-bold text-brand">{motivo ?? "Lista"}</span>
        {motivo === "OF mal leída" ? <OfMarcada of={linea.of} /> : null}
      </p>
      <CamposLinea linea={linea} onCambiar={onCambiar} telefono />
      <AccionesLinea linea={linea} onQuitar={onQuitar} onConfirmar={onConfirmar} />
    </div>
  );
}

export function LineasGuia({
  lineas,
  onCambiar,
  onQuitar,
  onAgregar,
}: {
  lineas: LineaGuia[];
  onCambiar: (i: number, cambio: Partial<LineaGuia>) => void;
  onQuitar: (i: number) => void;
  onAgregar: () => void;
}) {
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set());
  const alternar = (i: number) =>
    setAbiertas((s) => {
      const nuevo = new Set(s);
      if (nuevo.has(i)) nuevo.delete(i);
      else nuevo.add(i);
      return nuevo;
    });
  // Las con ⚠ arriba, sin perder su índice (onCambiar y onQuitar van por él). Una abierta cuenta
  // como con ⚠ mientras se escribe: si no, saltaba de lugar con el primer dígito (revisión 2026-12-01).
  const arriba = (i: number) => abiertas.has(i) || lineaConProblema(lineas[i]);
  const orden = lineas.map((_, i) => i).sort((x, y) => Number(arriba(y)) - Number(arriba(x)));

  return (
    <>
      {/* La lista llena el alto y se desvanece abajo (V2G8). */}
      <div className="relative flex min-h-[160px] flex-1 flex-col">
        <ul className={cn(LISTA, "min-h-0 flex-1 overflow-y-auto pb-12")}>
          {orden.map((i) => {
            const l = lineas[i];
            const of = ofValida(l.of);
            const motivo = motivoLinea(l);
            const telefono = normalizarTelefono(l.telefono);
            if (!abiertas.has(i)) {
              // Cerrada: la fila entera es el botón que la abre.
              return (
                <li key={i} className="border-t border-divider first:border-t-0">
                  <button
                    type="button"
                    onClick={() => alternar(i)}
                    aria-label={`Abrir la línea ${of ? formatoOf(of) : l.of}`}
                    className={cn("flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-surface", motivo && FILA_DESTACADA)}
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      {/* Una OF de otro largo vale igual y no lleva ⚠ (dueño, 2026-11-06). */}
                      <span className="font-mono text-sm font-semibold tabular-nums">{of ? formatoOf(of) : l.of || "Sin OF"}</span>
                      <span className="truncate text-sm font-medium text-muted">{l.destino || "Sin destino"}</span>
                    </span>
                    {motivo ? (
                      <span className={FICHA_SOLIDA}>{motivo}</span>
                    ) : (
                      <span className={cn(TEXTO_2, "shrink-0 tabular-nums")}>{telefono.ok ? telefono.telefono.legible : "Sin teléfono"}</span>
                    )}
                  </button>
                </li>
              );
            }
            return (
              <li key={i} className={cn("space-y-2 border-t border-divider px-3.5 py-3 first:border-t-0", motivo && FILA_DESTACADA)}>
                <p className="flex items-baseline justify-between gap-2 text-[13px]">
                  <span className="font-bold text-brand">{motivo ? `⚠ ${lineaPorConfirmar(l) ? "Por confirmar" : motivo}` : "Línea"}</span>
                  <button type="button" onClick={() => alternar(i)} className="text-muted">
                    Línea {i + 1}
                  </button>
                </p>
                {motivo === "OF mal leída" ? <OfMarcada of={l.of} /> : null}
                <CamposLinea linea={l} onCambiar={(c) => onCambiar(i, c)} />
                <AccionesLinea
                  linea={l}
                  onQuitar={() => {
                    setAbiertas(new Set());
                    onQuitar(i);
                  }}
                  onConfirmar={() => {
                    onCambiar(i, confirmacion(l));
                    alternar(i);
                  }}
                />
              </li>
            );
          })}
        </ul>
        <span className="pointer-events-none absolute inset-x-px bottom-px h-12 rounded-b-tarjeta bg-gradient-to-t from-card to-transparent" aria-hidden />
      </div>
      <button type="button" onClick={onAgregar} className={cn(BOTON_TEXTO, "shrink-0 text-sm text-muted")}>
        <Plus className="h-4 w-4" />
        Agregar línea
      </button>
    </>
  );
}
