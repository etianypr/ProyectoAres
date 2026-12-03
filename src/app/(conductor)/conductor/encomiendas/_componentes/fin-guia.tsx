"use client";

// El final de "Cargar la guía": ubicando las direcciones, corrigiendo con IA las
// que no se ubicaron (spec 018) y el paso 3.
//
// Spec 050 (diseño del dueño, 2026-11-30): «Listo» resuelve TODOS los lugares en duda del
// día antes de seguir —sin ubicar, calle repetida, solo la calle, y las propuestas de la IA
// por confirmar—, de a uno: la tarjeta del que toca arriba («⚠ 1 de 3») y los demás en
// «Siguientes», que se tocan para pasar a ellos. Mientras quede uno, el pie dice «Resuelve N
// direcciones para seguir» (pie-guia.tsx) y la ✕ solo pregunta si deshacer la carga (dueño,
// 2026-12-02: el botón «Deshacer carga» ocupaba espacio; cargar-guia.tsx).

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { ResumenCarga } from "@/lib/encomiendas/local/cargar-lineas";
import { leerPedidos, type Pedido } from "@/lib/encomiendas/local/almacen";
import { propuestasGuardadas, type PropuestaCorreccion } from "@/lib/encomiendas/local/corregir-direcciones";
import type { AvisoDireccion, CuentaDirecciones } from "@/lib/encomiendas/local/ubicar-carga";
import { formatoOf } from "@/lib/encomiendas/paquete";
import { lugarPorResolver, problemasDelPedido } from "@/lib/encomiendas/problemas";
import { ConfirmarCorrecciones } from "./confirmar-correcciones";
import { PorConfirmar } from "./por-confirmar";
import { FICHA_SOLIDA } from "./fichas";
import { FILA, LISTA, SECCION, TEXTO_2, TITULO_HOJA } from "./superficies";
import { UbicandoGuia } from "./ubicando-guia";
import { marcarPreguntados, useReubicarAlVolver } from "../_hooks/use-reubicar-al-volver";
import { useEscribiendoEn } from "../_hooks/use-escribiendo";
import { CASCADA, retrasoCascada } from "./movimiento";

export type FinGuia =
  | ({ tipo: "ubicando" | "corrigiendo"; hechos: number; total: number; quedan?: number | null } & EnVivo)
  | ({ tipo: "listo" } & ResumenCarga);

/** La lista «En vivo» de «Ubicando» (spec 050, V2G9): lo más reciente primero, y las cifras. */
type EnVivo = { enVivo?: AvisoDireccion[]; cuenta?: CuentaDirecciones };

/** Lo que queda por resolver en «Listo»: un pedido con su lugar en duda, o la propuesta de la
 *  IA para uno. */
type PorResolver = { pedido: Pedido; propuesta: PropuestaCorreccion | null };

export function VistaFinGuia({
  paso,
  fecha,
  onAplicada,
  onPendientes,
}: {
  paso: FinGuia;
  fecha: string;
  /** Sin uso: «Corregir con IA» salió de «Listo» (dueño, 2026-12-01); la IA corre sola al cargar. */
  lecturaIA?: boolean;
  /** Se confirmó una corrección: la pantalla vuelve a leer los pedidos. */
  onAplicada: () => void;
  /** «Corregir» una sin ubicar: abre su pedido. */
  onCorregir: (pedidoId: string) => void;
  /** Cuántos lugares quedan por resolver: el pie y la X se bloquean mientras haya. */
  onPendientes?: (n: number) => void;
}) {
  const [delDia, setDelDia] = useState<Pedido[] | null>(null);
  const [guardadas, setGuardadas] = useState<PropuestaCorreccion[]>([]);
  const [lectura, setLectura] = useState(0);
  const [activoId, setActivoId] = useState<string | null>(null);
  // Escribiendo en la tarjeta, «Siguientes» se esconde: con el teclado abierto tapaba el campo.
  const tarjetaRef = useRef<HTMLDivElement>(null);
  const escribiendo = useEscribiendoEn(tarjetaRef, `${activoId}-${lectura}`);
  const listo = paso.tipo === "listo";
  useEffect(() => {
    if (!listo) return;
    let vigente = true;
    void Promise.all([leerPedidos(fecha), propuestasGuardadas(fecha)])
      .then(([ps, pr]) => {
        if (!vigente) return;
        setDelDia(ps);
        setGuardadas(pr);
      })
      // Sin leer, «Listo» queda bloqueado (abajo): se reintenta en vez de dejarlo así.
      .catch(() => void setTimeout(() => vigente && setLectura((n) => n + 1), 1000));
    return () => {
      vigente = false;
    };
  }, [fecha, listo, lectura]);

  // Todo el día, no solo esta carga: si quedó algo de antes (la app se cerró a medias), se
  // resuelve aquí también. Las propuestas de esta carga y las guardadas, una por pedido.
  const cola = useMemo<PorResolver[]>(() => {
    if (!delDia || paso.tipo !== "listo") return [];
    const propuestas = new Map([...guardadas, ...paso.propuestas].map((p) => [p.pedidoId, p] as const));
    return delDia.filter(lugarPorResolver).map((pedido) => ({ pedido, propuesta: propuestas.get(pedido.id) ?? null }));
  }, [delDia, guardadas, paso]);

  // Lo que la carga ya preguntó con conexión no se vuelve a preguntar solo; lo que no alcanzó a
  // preguntar (cortada por la señal o con «Detener ubicación»), sí (dueño, 2026-12-01: «Listo»
  // sin conexión se destraba solo; «Detener ubicación»: «debería reintentar»).
  useEffect(() => {
    if (paso.tipo !== "listo" || paso.sinSenal) return;
    const sinIntentar = new Set(paso.sinIntentar ?? []);
    marcarPreguntados(paso.sinUbicar.map((s) => s.id).filter((id) => !sinIntentar.has(id)));
  }, [paso]);
  useReubicarAlVolver({
    activo: listo && delDia != null,
    sinPunto: cola.filter((x) => !x.propuesta && x.pedido.lat == null).map((x) => x.pedido),
    conPunto: delDia ?? [],
    alUbicar: () => {
      setLectura((n) => n + 1);
      onAplicada();
    },
  });

  // Mientras se leen los pedidos, bloqueado: antes quedaba libre ese momento (y para siempre si fallaba).
  const pendientes = delDia == null ? 1 : cola.length;
  useEffect(() => onPendientes?.(pendientes), [pendientes, onPendientes]);
  useEffect(() => () => onPendientes?.(0), [onPendientes]);

  if (paso.tipo !== "listo") return <UbicandoGuia corrigiendo={paso.tipo === "corrigiendo"} {...paso} />;

  const activo = cola.find((x) => x.pedido.id === activoId) ?? cola[0] ?? null;
  const siguientes = cola.filter((x) => x !== activo);
  const anclado = siguientes.length > 1;
  const resuelto = () => {
    setActivoId(null);
    setLectura((n) => n + 1);
    onAplicada();
  };

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h2 className={TITULO_HOJA}>{cola.length > 0 ? "Casi listo" : "Listo"}</h2>
        {cola.length > 0 && activo ? (
          <span className={cn(FICHA_SOLIDA, "h-7 font-bold")}>
            ⚠ {cola.indexOf(activo) + 1} de {cola.length}
          </span>
        ) : null}
      </div>

      <div ref={tarjetaRef} className="contents">
        {activo?.propuesta ? (
          <ConfirmarCorrecciones key={activo.pedido.id} destacada propuestas={[activo.propuesta]} onAplicada={resuelto} />
        ) : activo ? (
          <PorConfirmar key={activo.pedido.id} pedidos={[activo.pedido]} onResuelto={resuelto} />
        ) : null}
      </div>

      {/* «Siguientes» queda anclado abajo mientras haya más de uno (nota del dueño, V2G10), con
          fila y media a la vista: el resto, con scroll en la lista. Llega hasta el borde
          (-bottom-4 = el relleno de la ventana): antes quedaba 16 px más arriba, la tarjeta se
          asomaba por debajo y, con tres o más, la lista tapaba sus opciones (dueño, 2026-12-02:
          «siguientes se ve arriba de lo que sale abajo»). */}
      {siguientes.length > 0 && !escribiendo ? (
        <div
          className={cn(
            "-mx-4 mt-auto flex flex-col gap-2 bg-background px-4 pt-2",
            anclado ? "sticky -bottom-4 -mb-4 pb-4 shadow-[0_-12px_16px_-12px_rgb(var(--shadow-ink)/0.25)]" : "pb-1",
          )}
        >
          <h3 className={SECCION}>Siguientes</h3>
          <div className={cn(LISTA, anclado && "max-h-24 overflow-y-auto")}>
            {siguientes.map(({ pedido }, i) => (
              <button
                key={pedido.id}
                type="button"
                onClick={() => setActivoId(pedido.id)}
                style={retrasoCascada(i)}
                className={cn(FILA, CASCADA, "w-full text-left active:bg-surface")}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-mono text-sm font-semibold">{pedido.of ? formatoOf(pedido.of) : "Sin OF"}</span>
                  <span className={cn(TEXTO_2, "truncate")}>{pedido.direccion || "Sin dirección"}</span>
                </span>
                <span className={FICHA_SOLIDA}>{problemasDelPedido(pedido).find((p) => p.tipo !== "lejana" && p.tipo !== "horario")?.texto ?? "Sin ubicar"}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
