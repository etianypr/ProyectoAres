"use client";

// La dirección de la etiqueta cuando no es la de la guía (spec 049; dueño, 2026-11-27: «no
// debería ser una alerta, sino una funcionalidad»). No es ⚠: no suma en «Por resolver» ni avisa
// dos paradas antes. Se ofrece al escanear y queda aquí, arriba del formulario, hasta que el
// conductor elija. Pendiente del dueño: cuándo sale y su mensaje.

import { useState } from "react";
import { mantenerDireccionDeGuia, type Pedido } from "@/lib/encomiendas/local/almacen";
import { usarDireccionDeEtiqueta } from "@/lib/encomiendas/local/direccion-etiqueta";

const BOTON =
  "shrink-0 rounded-full border border-separator bg-card px-3 py-1.5 text-xs font-semibold text-brand active:scale-[0.97] disabled:opacity-50";

export function OtraDireccionEtiqueta({ pedido, onResuelto }: { pedido: Pedido; onResuelto: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const oferta = pedido.direccionEtiqueta;
  if (!oferta || oferta.mantenerGuia) return null;

  async function hacer(accion: () => Promise<unknown>) {
    setOcupado(true);
    setError(null);
    try {
      await accion();
      onResuelto();
    } catch {
      setError("No se pudo guardar. Vuelve a intentarlo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="shrink-0 space-y-2 border-b border-divider px-4 py-3 text-sm">
      <p className="font-semibold">La etiqueta dice otra dirección:</p>
      <p className="rounded-xl bg-surface px-3 py-2">{oferta.direccion}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={ocupado}
          onClick={() => hacer(() => usarDireccionDeEtiqueta(pedido.id, oferta.direccion))}
          className={BOTON}
        >
          Usar dirección de la etiqueta
        </button>
        <button type="button" disabled={ocupado} onClick={() => hacer(() => mantenerDireccionDeGuia(pedido.id))} className={BOTON}>
          Mantener la de la guía
        </button>
      </div>
      {error ? <p className="rounded-xl bg-danger-bg px-3 py-2 text-xs text-danger">{error}</p> : null}
    </div>
  );
}
