"use client";

// Cierre del día con borrado (spec 007): antes de borrar, el conductor ve lo que
// no se entregó (vuelve a Starken) y confirma.
//
// Dos momentos:
//   · al abrir la app, si quedaron días anteriores con datos: se muestran de a
//     uno, del más viejo, y no se pueden saltar (FR-003);
//   · el de hoy, con la ruta completada: se abre con «Cerrar día» de la cabecera (spec 050,
//     D1 → D2) y no solo, y la flecha atrás lo deja para después. Antes salía solo al cerrar
//     la última parada y tapaba «Ruta completada», que en el diseño es lo que se ve primero.

import { useCallback, useEffect, useState } from "react";
import { olvidarEstampillas } from "@/components/direccion/estampilla-mapa";
import { olvidarMemoriasDelDia } from "@/lib/encomiendas/local/olvidar-memorias";
import {
  borrarSueltos,
  cerrarYBorrarDia,
  cifrasDelDia,
  diasPorBorrar,
  leerPedidos,
  leerRuta,
  noEntregadosDelDia,
  type Pedido,
} from "@/lib/encomiendas/local/almacen";
import { tiempoEnRuta, type TiempoEnRuta } from "./tiempo-en-ruta";

export type CierrePendiente = {
  fecha: string;
  /** Hoy se puede dejar para después; un día anterior, no. */
  esHoy: boolean;
  asignados: number;
  entregadas: number;
  /** Cobros en la puerta (spec 005): lo cobrado de lo que había que cobrar. */
  porPagar: number;
  aCobrar: number;
  cobrado: number;
  noEntregados: Pedido[];
  /** De «Iniciar ruta» a la última entrega (D2); null sin salida o sin nada cerrado. */
  tiempo: TiempoEnRuta | null;
};

export function useCierreDia({
  fecha,
  hoyCerrado,
  alBorrar,
}: {
  fecha: string;
  /** El día de hoy está cerrado y todavía tiene sus datos en el teléfono. */
  hoyCerrado: boolean;
  /** Después de borrar: volver a leer el día. */
  alBorrar: () => Promise<unknown> | void;
}) {
  const [anteriores, setAnteriores] = useState<string[]>([]);
  const [hoyPedido, setHoyPedido] = useState(false);
  const [leido, setLeido] = useState<CierrePendiente | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    // Antes, lo suelto de días anteriores (fotos y propuestas sin pedidos): se va
    // sin preguntar, no es un día trabajado (spec 033, G5).
    borrarSueltos(fecha)
      .catch(() => 0)
      .then(() => diasPorBorrar(fecha))
      .then((f) => vigente && setAnteriores(f))
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [fecha]);

  const objetivo = anteriores[0] ?? (hoyCerrado && hoyPedido ? fecha : null);
  // Lo leído vale solo para el día que sigue siendo el objetivo.
  const pendiente = objetivo && leido?.fecha === objetivo ? leido : null;

  useEffect(() => {
    if (!objetivo) return;
    let vigente = true;
    void Promise.all([leerPedidos(objetivo), noEntregadosDelDia(objetivo), leerRuta(objetivo).catch(() => null)])
      .then(([pedidos, noEntregados, ruta]) => {
        if (!vigente) return;
        const { porPagar, aCobrar, cobrado } = cifrasDelDia(objetivo, null, pedidos);
        setLeido({
          fecha: objetivo,
          esHoy: objetivo === fecha,
          asignados: pedidos.length,
          entregadas: pedidos.filter((p) => p.resultado === "entregado").length,
          porPagar,
          aCobrar,
          cobrado,
          noEntregados,
          tiempo: tiempoEnRuta(ruta?.inicioReparto, pedidos, ruta?.cierre),
        });
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [objetivo, fecha]);

  const confirmar = useCallback(async () => {
    if (!pendiente || borrando) return;
    setBorrando(true);
    setError(null);
    try {
      await cerrarYBorrarDia(pendiente.fecha);
      // Lo que quedó en memoria con puntos y direcciones de destinatarios (spec 038; el
      // almacén ya lo olvida al borrar, y repetirlo no cuesta nada). Las fotos del mapa de
      // cada dirección viven en components/, que lib no puede importar (A1): van aparte.
      olvidarMemoriasDelDia();
      olvidarEstampillas();
      setLeido(null);
      // Una segunda ruta el mismo día no abre «Día finalizado» sola (revisión 2026-12-01).
      if (pendiente.esHoy) setHoyPedido(false);
      if (!pendiente.esHoy) setAnteriores((a) => a.filter((f) => f !== pendiente.fecha));
      await alBorrar();
    } catch {
      setError("No se pudieron borrar los datos del día. Vuelve a intentarlo.");
    } finally {
      setBorrando(false);
    }
  }, [pendiente, borrando, alBorrar]);

  const aplazar = useCallback(() => {
    // El de un día anterior no se aplaza (FR-003): borrar `leido` lo escondía para siempre, porque
    // el objetivo no cambia y no se vuelve a leer (revisión 2026-12-02).
    if (!pendiente?.esHoy) return;
    setHoyPedido(false);
    // Al reabrir se vuelve a leer: entremedio pudo cambiar una parada (revisión 2026-12-01).
    setLeido(null);
  }, [pendiente]);

  /** Abre el cierre de hoy: «Cerrar día» en la cabecera (D1), también después de aplazarlo. */
  const reabrir = useCallback(() => setHoyPedido(true), []);

  return { pendiente, borrando, error, confirmar, aplazar, reabrir };
}
