"use client";

// El formulario de un pedido EN EL TELÉFONO (Editar pedido P2/M3, Nuevo pedido M11; spec 050,
// diseño del dueño): «CONTACTO» y «ENTREGA» en tarjetas con filas de formulario (fila-campo.tsx),
// el mapa del punto dentro de «ENTREGA», «Paquete» y la nota en filas, y «Guardar» clavado
// abajo. Lo que hace está en _hooks/use-pedido-form.ts (sale de aquí por A7): guarda en
// IndexedDB y solo toca la red para ubicar la dirección; una dirección en duda se elige antes de
// guardar (resolver-direccion.tsx).

import { useEffect, useRef, useState } from "react";
import { Check, Hash, MapPin, Phone, Save, StickyNote, User } from "lucide-react";
import { DireccionInput } from "@/components/direccion/direccion-input";
import { MapaPunto } from "@/components/direccion/mapa-punto";
import { cn } from "@/lib/comun/utils";
import { formatoOf } from "@/lib/encomiendas/paquete";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import type { EtiquetaParaPedido } from "../_hooks/guardar-etiqueta-viva";
import { usePedidoForm, type CambiosForm } from "../_hooks/use-pedido-form";
import { ResolverDireccion } from "./resolver-direccion";
import { SeccionPaquete, SelectorCobro } from "./seccion-paquete";
import { ENTRADA_FILA, FilaAbre, FilaCampo, SeccionForm, TituloSeccion } from "./fila-campo";
import { BOTON_PRINCIPAL } from "./botones";

export type { CambiosForm };


export function PedidoFormLocal({
  pedido,
  fecha,
  etiqueta,
  ofInicial,
  onGuardado,
  onCambios,
}: {
  /** Pedido a editar. Sin esto es uno nuevo. */
  pedido?: Pedido;
  /** Una etiqueta escaneada que no estaba en la guía (spec 005; dueño, 2026-11-25). */
  etiqueta?: EtiquetaParaPedido;
  /** La OF que se buscó y no estaba (buscador). */
  ofInicial?: string;
  /** Día de trabajo al que pertenece un pedido nuevo. */
  fecha: string;
  /** Guardado, con la advertencia que quedó (o null). */
  onGuardado: (aviso?: string | null) => void;
  /** El teléfono escrito, si es válido (spec 033). */
  onCambios?: (c: CambiosForm) => void;
}) {
  const f = usePedidoForm({ pedido, fecha, etiqueta, ofInicial, onGuardado, onCambios });
  const { campos, set, editando, telefono, telefonoEscrito } = f;
  // La nota de un pedido que se corrige va en una fila que se abre; al cargar uno nuevo, siempre.
  const [conNota, setConNota] = useState(Boolean(pedido?.notas) || !editando);
  const telefonoOk = telefonoEscrito && telefono.ok && !telefono.aviso;
  const respuesta = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (f.porResolver || f.error || f.aviso) respuesta.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [f.porResolver, f.error, f.aviso]);

  return (
    // El botón de guardar clavado abajo y solo los campos con scroll: un formulario que se llena
    // treinta veces al día no puede pedir un gesto extra para cerrarse.
    <form onSubmit={f.onSubmit} className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-4">
        <SeccionForm titulo="Destinatario">
          <FilaCampo icono={User} etiqueta="Nombre" htmlFor="pl_nombre">
            <input
              id="pl_nombre"
              placeholder={editando ? "Nombre y apellido" : "Nombre y apellido (opcional)"}
              value={campos.nombre}
              onChange={(e) => set("nombre", e.target.value)}
              autoCapitalize="words"
              autoComplete="off"
              enterKeyHint="next"
              className={ENTRADA_FILA}
            />
          </FilaCampo>
          <FilaCampo
            icono={Phone}
            etiqueta="Teléfono"
            htmlFor="pl_telefono"
            aviso={telefonoEscrito && (!telefono.ok || Boolean(telefono.aviso))}
            extra={
              telefonoOk && telefono.ok ? (
                <>✓ {telefono.telefono.legible}</>
              ) : telefonoEscrito && !telefono.ok ? (
                telefono.motivo
              ) : telefono.ok && telefono.aviso ? (
                telefono.aviso
              ) : null
            }
          >
            <div className="flex items-baseline gap-1.5">
              {/* El +56 9 fijo (M11): se escribe solo el resto. */}
              {!editando && !campos.telefono.trim().startsWith("+") ? <span className="shrink-0 font-mono text-base text-muted">+56 9</span> : null}
              <input
                id="pl_telefono"
                type="tel"
                inputMode="tel"
                placeholder={editando ? "9 1234 5678" : ""}
                value={campos.telefono}
                onChange={(e) => set("telefono", e.target.value)}
                autoComplete="off"
                enterKeyHint="next"
                className={cn(ENTRADA_FILA, "tabular-nums", !editando && "font-mono font-semibold")}
              />
            </div>
          </FilaCampo>
          {f.numeroCambiado ? (
            <p className="border-t border-divider px-3.5 py-2 text-xs font-medium text-warn">Número distinto: se descarta la respuesta del anterior.</p>
          ) : null}
        </SeccionForm>

        <SeccionForm titulo="Entrega">
          {editando ? <FilaOf f={f} /> : null}
          <FilaCampo
            icono={MapPin}
            etiqueta="Dirección *"
            htmlFor="pl_direccion"
            extra={f.puntoPreview ? "✓ ubicada" : null}
          >
            <DireccionInput
              id="pl_direccion"
              sinCaja
              placeholder="Calle y número"
              value={campos.direccion}
              onChange={(texto) => set("direccion", texto)}
              onSeleccionar={f.elegir}
              confirmada={f.direccionConfirmada}
            />
          </FilaCampo>
          {/* El punto que usará la ruta, dentro de la tarjeta (P2/M3). */}
          {f.puntoPreview ? (
            <div className="relative mx-2 mb-2 overflow-hidden rounded-xl">
              <MapaPunto lat={f.puntoPreview.lat} lng={f.puntoPreview.lng} etiqueta={campos.direccion} alto={120} destacado />
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-card/95 px-2.5 py-1 text-xs font-semibold shadow-float">
                Punto que usará la ruta
              </span>
            </div>
          ) : null}
          {!editando ? (
            <FilaCampo icono={StickyNote} etiqueta="Notas" htmlFor="pl_notas">
              <input
                id="pl_notas"
                placeholder="Depto., timbre, referencia"
                value={campos.notas}
                onChange={(e) => set("notas", e.target.value)}
                autoComplete="off"
                enterKeyHint="next"
                className={ENTRADA_FILA}
              />
            </FilaCampo>
          ) : null}
          {!editando ? <FilaOf f={f} /> : null}
        </SeccionForm>

        {pedido ? (
          <div className="flex flex-col">
            <div className="overflow-hidden rounded-tarjeta bg-card shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(var(--shadow-ink)/0.05)]">
              <SeccionPaquete form={f.paquete} fotoGuardadaId={pedido.fotoId} deshabilitado={f.guardando} />
              {conNota ? (
                <FilaCampo icono={StickyNote} etiqueta="Nota" htmlFor="pl_notas">
                  <textarea
                    id="pl_notas"
                    rows={2}
                    placeholder="Depto., timbre, referencia"
                    value={campos.notas}
                    onChange={(e) => set("notas", e.target.value)}
                    autoFocus={!pedido.notas}
                    className={cn(ENTRADA_FILA, "resize-none")}
                  />
                </FilaCampo>
              ) : (
                <FilaAbre icono={StickyNote} titulo="Agregar nota" onClick={() => setConNota(true)} />
              )}
            </div>
          </div>
        ) : (
          <section className="mt-2 flex flex-col gap-2.5">
            <TituloSeccion>Cobro</TituloSeccion>
            <SelectorCobro valor={f.cobro == null ? null : f.cobro === "si"} onCambiar={(porPagar) => f.setCobro(porPagar ? "si" : "no")} />
          </section>
        )}

        {/* Lo que dice «Guardar» se lleva a la vista: quedaba al final, bajo el pie (2026-12-02). */}
        <div ref={respuesta} className="flex flex-col gap-2.5 empty:hidden">
          {f.porResolver ? (
            <ResolverDireccion porResolver={f.porResolver} guardando={f.guardando} onElegir={(c) => void f.elegirCandidato(c)} />
          ) : null}
          {f.error ? <p className="rounded-xl bg-danger-bg px-3 py-2 text-sm font-medium text-danger">{f.error}</p> : null}
          {f.aviso ? <p className="rounded-xl bg-warn-bg px-3 py-2 text-sm font-medium text-warn">{f.aviso}</p> : null}
        </div>
      </div>

      {/* Un solo botón, a todo el ancho y clavado abajo en un pie blanco (P2/M11). */}
      <div className="shrink-0 bg-card px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-1px_0_var(--divider),0_-8px_24px_rgb(var(--shadow-ink)/0.06)]">
        <button type="submit" disabled={f.guardando || f.lugarEnDuda} className={BOTON_PRINCIPAL}>
          {editando ? <Save className="h-5 w-5" /> : <Check className="h-4 w-4" />}
          {f.guardando ? "Guardando…" : editando ? "Guardar cambios" : "Guardar pedido"}
        </button>
      </div>
    </form>
  );
}

/** La OF: en mono y con su formato mientras no se escribe (P2/M3); «Solo números» al cargar. */
function FilaOf({ f }: { f: ReturnType<typeof usePedidoForm> }) {
  const [escribiendo, setEscribiendo] = useState(false);
  return (
    <FilaCampo icono={Hash} etiqueta="OF" htmlFor="pl_of" aviso={Boolean(f.ofEscrita) && !f.of}>
      <input
        id="pl_of"
        inputMode="numeric"
        placeholder="Solo números"
        value={!escribiendo && f.of ? formatoOf(f.of) : f.ofTexto}
        onFocus={() => setEscribiendo(true)}
        onBlur={() => setEscribiendo(false)}
        onChange={(e) => f.setOfTexto(e.target.value)}
        autoComplete="off"
        enterKeyHint="next"
        className={cn(ENTRADA_FILA, "font-mono text-[15px] font-semibold tabular-nums")}
      />
    </FilaCampo>
  );
}
