"use client";

// Paso 2 del día (spec 027): los pedidos de la guía con ⚠, primero y aparte,
// cada uno con su problema escrito; los demás, plegados en una fila. Antes los
// en duda quedaban mezclados entre todos y solo "Sin ubicar" se marcaba.

import type { Pedido } from "@/lib/encomiendas/local/almacen";
import { PorConfirmar, sePuedeResolverAqui } from "./por-confirmar";
import { Plegable } from "./plegable";
import { ListaPedidos } from "./pedidos-fuera";
import { Seccion } from "./seccion";

export function PorResolver({
  conProblema,
  listos,
  onEditar,
  onEliminar,
  onRecargar,
}: {
  /** Sin uso desde que salió «Corregir con IA» de aquí (dueño, 2026-12-01). */
  fecha?: string;
  conProblema: Pedido[];
  listos: Pedido[];
  sinUbicar?: number;
  lecturaIA?: boolean;
  onEditar: (pedido: Pedido) => void;
  onEliminar: (pedidoId: string) => void;
  onRecargar: () => void;
}) {
  const aqui = conProblema.filter(sePuedeResolverAqui);
  const otros = conProblema.filter((p) => !aqui.includes(p));
  return (
    <>
      <Seccion titulo={`Por resolver · ${conProblema.length}`}>
        {/* Lo de lugar se resuelve aquí mismo, sin abrir el pedido (dueño, 2026-11-16). */}
        {aqui.length > 0 ? <PorConfirmar pedidos={aqui} onResuelto={onRecargar} /> : null}
        {otros.length > 0 ? <ListaPedidos pedidos={otros} onEditar={onEditar} onEliminar={onEliminar} /> : null}
        <div className="mb-2" />
      </Seccion>
      {listos.length > 0 ? (
        <Seccion titulo={`Listos · ${listos.length}`}>
          <Plegable resumen={listos.length === 1 ? "1 pedido ubicado" : `${listos.length} pedidos ubicados`}>
            <ListaPedidos pedidos={listos} onEditar={onEditar} onEliminar={onEliminar} />
          </Plegable>
        </Seccion>
      ) : null}
    </>
  );
}
