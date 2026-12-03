"use client";

// Lo que no se entregó en el día: hay que devolverlo a Starken (spec 007). La
// OF va primero en cada fila: es lo que se busca en el galpón (spec 003).
// Spec 050 (D1/D2): el cuadrado chico rojo con ✕ (no entregado) o con contorno y reloj (sin
// visitar), la OF en mono, la dirección debajo y la ficha sólida o de contorno. `cabecera` es la
// primera fila de la lista («No entregados · N»), como en el diseño.

import { Clock, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import { formatoOf, nombreVisible } from "@/lib/encomiendas/paquete";
import { FICHA_CONTORNO, FICHA_SOLIDA_PELIGRO } from "./fichas";
import { NumParada } from "./num-parada";
import { CASCADA, retrasoCascada } from "./movimiento";
import { FILA, LISTA, TARJETA, TEXTO_2 } from "./superficies";

export function ListaNoEntregados({ pedidos, cabecera }: { pedidos: Pedido[]; cabecera?: React.ReactNode }) {
  if (pedidos.length === 0) {
    return <p className={cn(TARJETA, "text-sm text-muted")}>Todos los pedidos fueron entregados. Sin devoluciones.</p>;
  }
  return (
    <ul className={LISTA}>
      {cabecera ? <li className={FILA}>{cabecera}</li> : null}
      {pedidos.map((p, i) => {
        const no = p.resultado === "no_entregado";
        return (
          <li key={p.id} className={cn(FILA, CASCADA, "gap-3")} style={retrasoCascada(i + 1)}>
            <NumParada
              chico
              className={
                no
                  ? "bg-danger shadow-[0_3px_8px_var(--sombra-peligro)]"
                  : "bg-card text-muted shadow-[inset_0_0_0_1.5px_var(--border-strong)]"
              }
            >
              {no ? <X className="h-4 w-4" aria-hidden /> : <Clock className="h-4 w-4" aria-hidden />}
            </NumParada>
            <div className="min-w-0 flex-1">
              {p.of ? (
                <p className="font-mono text-sm font-bold tabular-nums">OF {formatoOf(p.of)}</p>
              ) : (
                <p className="truncate text-sm font-semibold">{nombreVisible(p)}</p>
              )}
              <p className={cn(TEXTO_2, "truncate")}>{p.direccion}</p>
            </div>
            <span className={no ? FICHA_SOLIDA_PELIGRO : FICHA_CONTORNO}>{no ? "No entregado" : "Sin visitar"}</span>
          </li>
        );
      })}
    </ul>
  );
}
