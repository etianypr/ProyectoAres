"use client";

// La lista de paradas de la ruta del día, en la hoja (sale de pantalla.tsx, spec
// 002 T037).

import { memo, useState } from "react";
import { Check, Pencil, Phone, RotateCw, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatoOf, nombreVisible } from "@/lib/encomiendas/paquete";
import { sePuedeCambiar, type Pedido } from "@/lib/encomiendas/local/almacen";
import type { ResultadoVisita } from "@/lib/encomiendas/estados";
import type { Parada } from "../_hooks/use-dia-trabajo";
import { CampoBuscar } from "./campo-buscar";
import { FilaDeslizable } from "./fila-deslizable";
import { FotoYFichas } from "./tarjeta-parada";
import { LISTA } from "./superficies";
import { Seccion } from "./seccion";

// Memorizada: con 60 paradas es lo más pesado de la hoja, y la pantalla se
// vuelve a dibujar con cada lectura del GPS. Solo se redibuja si cambia algo
// suyo (las acciones llegan estables, ver use-evento.ts).
export const RutaDelDia = memo(function RutaDelDia({
  paradas,
  activaId,
  entregadas,
  porcentaje,
  onEliminar,
  onEditar,
  onCambiar,
  onLlamar,
  onBuscar,
  soloLista = false,
}: {
  paradas: Parada[];
  activaId: string | null;
  /** Entregadas de la ruta y su porcentaje, para la barra. */
  entregadas: number;
  porcentaje: number;
  /** Entregas que dan el bono (spec 006); null = sin bono. */
  metaBono: number | null;
  entregadasDelDia: number;
  onEliminar: (pedidoId: string) => void;
  /** Tocar una parada pendiente abre su edición: con la ruta armada se corrige
   *  ahí la OF, el teléfono o la dirección (terreno 2026-10-29). */
  onEditar: (pedido: Pedido) => void;
  /** Tocar una parada cerrada ofrece pasarla a otro estado (spec 033, G5; dueño
   *  2026-11-13), mientras su evento se pueda borrar en el servidor (< 12 h). */
  onCambiar: (pedidoId: string, nuevo: ResultadoVisita) => void;
  /** El teléfono de cada fila pendiente (spec 050, P1): llamar sin abrirla. */
  onLlamar?: (parada: Parada) => void;
  /** «Buscar OF o dirección», bajo la barra (dueño, 2026-12-01); estable (useEvento). */
  onBuscar?: () => void;
  /** Sin título ni barra: la ruta plegada de un día terminado (spec 027). */
  soloLista?: boolean;
}) {
  // La fila abierta (una a la vez): la pendiente muestra su foto y fichas (P3); la cerrada,
  // además, los tres estados para cambiarla (P12).
  const [abierta, setAbierta] = useState<string | null>(null);
  const lista = (
    <ol className={LISTA}>
      {paradas.map((p, i) => {
        const esActiva = p.pedido.id === activaId;
        const pendiente = p.pedido.resultado === "pendiente";
        const cambiable = !pendiente && sePuedeCambiar(p.pedido);
        const abrible = pendiente || cambiable;
        const estaAbierta = abierta === p.pedido.id;
        return (
          <FilaDeslizable
            key={p.pedido.id}
            separador={i > 0}
            etiqueta={nombreVisible(p.pedido)}
            onEliminar={() => onEliminar(p.pedido.id)}
            // Una parada ya cerrada no se desliza: es el registro del día, lo que el jefe va a
            // mirar después. Para eliminarla hay que dejarla pendiente.
            habilitado={pendiente}
            className={esActiva ? "bg-brand-soft" : "bg-card"}
          >
            <div className="flex items-center gap-2.5 px-3.5 py-3">
              <button
                type="button"
                disabled={!abrible}
                aria-expanded={abrible ? estaAbierta : undefined}
                onClick={() => setAbierta((x) => (x === p.pedido.id ? null : p.pedido.id))}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                {/* El número en su cuadrado (spec 050); la activa, llena: no solo el color. */}
                <span
                  className={cn(
                    "flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] font-mono text-[13px] font-bold tabular-nums",
                    esActiva ? "bg-brand text-brand-foreground shadow-[0_3px_8px_var(--sombra-marca)]" : "bg-background text-muted",
                  )}
                >
                  {p.secuencia}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[15px] font-medium leading-tight", p.pedido.resultado === "entregado" && "text-muted")}>
                    {p.pedido.direccion || "Sin dirección"}
                  </span>
                  <span className="block truncate text-xs text-muted">{p.pedido.of ? `OF ${formatoOf(p.pedido.of)}` : "OF"}</span>
                </span>
              </button>
              {pendiente && p.pedido.telefono && onLlamar ? (
                <button
                  type="button"
                  onClick={() => onLlamar(p)}
                  aria-label={`Llamar a la parada ${p.secuencia}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface"
                >
                  <Phone className="h-5 w-5" />
                </button>
              ) : null}
              {p.pedido.resultado === "entregado" ? (
                <Check className="h-5 w-5 shrink-0 text-ok" aria-label="Entregado" />
              ) : p.pedido.resultado === "no_entregado" ? (
                <X className="h-5 w-5 shrink-0 text-danger" aria-label="No entregado" />
              ) : null}
            </div>
            {estaAbierta ? (
              <div className="animate-expand flex flex-col gap-3 px-3 pb-3">
                <div className="flex items-start gap-2">
                  <FotoYFichas pedido={p.pedido} enLista className="min-w-0 flex-1" />
                  {/* Corregirla sin hacerla la activa: el lápiz, como en la parada. */}
                  {pendiente ? (
                    <button
                      type="button"
                      onClick={() => onEditar(p.pedido)}
                      aria-label="Editar pedido"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted active:scale-[0.97]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                {cambiable ? (
                  <CambiarEstado
                    actual={p.pedido.resultado}
                    onElegir={(nuevo) => {
                      setAbierta(null);
                      onCambiar(p.pedido.id, nuevo);
                    }}
                  />
                ) : null}
              </div>
            ) : null}
          </FilaDeslizable>
        );
      })}
    </ol>
  );
  if (soloLista) return lista;
  return (
    <Seccion titulo="Ruta del día">
      <div className="mb-2.5 flex items-center gap-2.5">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-divider">
          <div className="h-full rounded-full bg-ok transition-[width] duration-500" style={{ width: `${porcentaje}%` }} />
        </div>
        <span className="shrink-0 text-[13px] font-semibold tabular-nums">
          {entregadas} de {paradas.length}
        </span>
      </div>
      {/* Bajo la barra y sobre las paradas (dueño, 2026-12-01: «debería estar bajo la barra de
          ruta del día dentro de la pestaña de los pedidos»). */}
      {onBuscar ? (
        <div className="mb-2.5">
          <CampoBuscar onBuscar={onBuscar} />
        </div>
      ) : null}
      {lista}
    </Seccion>
  );
});

const OPCIONES: { valor: ResultadoVisita; texto: string; Icono: typeof Check; tono: string; lleno: string }[] = [
  { valor: "entregado", texto: "Entregado", Icono: Check, tono: "text-ok", lleno: "bg-ok-bg" },
  { valor: "no_entregado", texto: "No entregado", Icono: X, tono: "text-danger", lleno: "bg-danger-bg" },
  { valor: "pendiente", texto: "Pendiente", Icono: RotateCw, tono: "text-warn", lleno: "bg-warn-bg" },
];

/** Los tres estados de una parada cerrada (P12): el actual, lleno y sin acción. */
function CambiarEstado({ actual, onElegir }: { actual: ResultadoVisita; onElegir: (nuevo: ResultadoVisita) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {OPCIONES.map(({ valor, texto, Icono, tono, lleno }) => (
        <button
          key={valor}
          type="button"
          disabled={valor === actual}
          aria-pressed={valor === actual}
          onClick={() => onElegir(valor)}
          className={cn(
            "flex h-11 items-center justify-center gap-1 rounded-full text-[13px] font-semibold active:scale-[0.97]",
            tono,
            valor === actual ? cn(lleno, "font-bold") : "border border-separator bg-card",
          )}
        >
          <Icono className="h-4 w-4 shrink-0" />
          {texto}
        </button>
      ))}
    </div>
  );
}
