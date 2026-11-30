"use client";

// La etiqueta dice otra dirección que la guía, en el escáner en vivo (spec 049; dueño, 2026-11-27:
// «no debería ser una alerta, sino una funcionalidad»): la lectura se pausa y el conductor elige.
// La elección queda en el pedido (`direccionEtiqueta`). Aparte de use-escaner-vivo.ts (A7).
//
// Un toque a la vez: «Usar dirección de la etiqueta» ubica la dirección (puede preguntarle a
// Google), y un segundo toque la ubicaba dos veces; un «Mantener» durante esa espera quedaba pisado.

import { useCallback, useRef, useState } from "react";
import { mantenerDireccionDeGuia, type Pedido } from "@/lib/encomiendas/local/almacen";
import { usarDireccionDeEtiqueta } from "@/lib/encomiendas/local/direccion-etiqueta";

export function useOfertaEtiqueta({
  avisarCambio,
  seguir,
  alAvisar,
}: {
  avisarCambio: () => void;
  /** Elegido: la lectura sigue. */
  seguir: () => void;
  /** Lo que pasó con «Usar dirección de la etiqueta» (spec 033), para la tarjeta de la etiqueta. */
  alAvisar: (aviso: string | null) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  /** No se pudo guardar: la oferta sigue a la vista para volver a intentarlo. */
  const [error, setError] = useState<string | null>(null);
  const trabajando = useRef(false);

  const elegir = useCallback(
    async (accion: () => Promise<string | null>) => {
      if (trabajando.current) return;
      trabajando.current = true;
      setOcupado(true);
      setError(null);
      try {
        alAvisar(await accion());
        avisarCambio();
        seguir();
      } catch {
        setError("No se pudo guardar. Vuelve a intentarlo.");
      } finally {
        trabajando.current = false;
        setOcupado(false);
      }
    },
    [alAvisar, avisarCambio, seguir],
  );

  const usar = useCallback(
    (pedido: Pedido, direccion: string) =>
      elegir(async () => {
        const como = await usarDireccionDeEtiqueta(pedido, direccion);
        return como === "ubicada"
          ? "Dirección actualizada. Recalcula la ruta para reordenar la parada."
          : como === "en_duda"
            ? "Dirección actualizada con dudas: se usó la primera opción (⚠)."
            : "Dirección actualizada, sin ubicar.";
      }),
    [elegir],
  );

  /** «Mantener la de la guía»: queda guardado y esa dirección no se vuelve a ofrecer. */
  const mantener = useCallback(
    (pedido: Pedido) =>
      elegir(async () => {
        await mantenerDireccionDeGuia(pedido.id);
        return null;
      }),
    [elegir],
  );

  return { usar, mantener, ocupado, error };
}
