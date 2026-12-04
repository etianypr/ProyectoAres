"use client";

// Lo que el conductor corrige en la tarjeta del escáner en vivo: ✎ del teléfono y del nombre, y
// «−1 bulto». Salió de use-escaner-vivo.ts al pasar las 400 líneas (A7, 2026-12-03).

import { useCallback, type Dispatch, type SetStateAction } from "react";
import { fijarNombre, fijarTelefono, quitarBulto, sePuedeQuitarBulto, type ResultadoEscaneo } from "@/lib/encomiendas/local/almacen";
import type { DatoAMano, EnCurso, EstadoVivo } from "./estado-escaner-vivo";

export function useCorreccionesVivo({
  fecha,
  cambiarEnCurso,
  setEstado,
  avisarCambio,
}: {
  fecha: string;
  /** Cambia la etiqueta en curso si es la de ese pedido y la vuelve a mostrar; false si no lo es. */
  cambiarEnCurso: (pedidoId: string, cambio: (e: EnCurso) => void) => boolean;
  setEstado: Dispatch<SetStateAction<EstadoVivo>>;
  avisarCambio: () => void;
}) {
  /** ✎ del teléfono (dueño, 2026-11-26: ML Kit confunde 0/9 y 9/3) y del nombre (2026-12-03): lo
   *  escrito (el teléfono, ya +569…) va al pedido y ninguna lectura lo pisa. `pedidoId`: el de la
   *  tarjeta en que se tocó ✎, no siempre la etiqueta en curso (revisión 2026-12-01). */
  const corregirDato = useCallback(
    async (campo: DatoAMano, valor: string, pedidoId: string) => {
      const pedido = await (campo === "telefono" ? fijarTelefono : fijarNombre)(pedidoId, valor).catch(() => null);
      if (!pedido) return false;
      const marca = campo === "telefono" ? "telefonoAMano" : "nombreAMano";
      // Con un dato escrito ya no es «Solo el código».
      const enCurso = cambiarEnCurso(pedidoId, (e) => Object.assign(e, { [marca]: true, conDato: true, r: e.r ? { ...e.r, pedido } : e.r }));
      // La tarjeta a la vista puede ser de otra lectura (otra caja entró sin mostrarse): igual se ve.
      if (!enCurso) setEstado((s) => (s.tipo === "etiqueta" && s.r.pedido.id === pedidoId ? { ...s, r: { ...s.r, pedido }, [marca]: true, conDato: true } : s));
      avisarCambio();
      return true;
    },
    [cambiarEnCurso, setEstado, avisarCambio],
  );

  /** «−1 bulto» (spec 033): deshace el bulto que sumó la etiqueta de la tarjeta a la vista. */
  const quitarUno = useCallback(
    async (visto: ResultadoEscaneo) => {
      if (!sePuedeQuitarBulto(visto)) return;
      const r = await quitarBulto(fecha, visto).catch(() => null);
      if (!r) return;
      avisarCambio();
      cambiarEnCurso(r.pedido.id, (e) => {
        e.r = r;
      });
    },
    [fecha, cambiarEnCurso, avisarCambio],
  );

  return { corregirDato, quitarUno };
}
