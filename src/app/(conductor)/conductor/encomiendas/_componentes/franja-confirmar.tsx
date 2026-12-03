"use client";

// Una pregunta antes de perder algo (spec 033): «¿Descartar 6 líneas leídas?». Va en el
// lugar del botón principal, así el pulgar la encuentra donde iba a tocar.
//
// Spec 050 (diseño del dueño, V2G12): una tarjeta con barra roja a la izquierda, la pregunta
// en rojo y en negrita con su consecuencia debajo, y dos botones de 44: volver (contorno) a la
// izquierda y el que pierde algo, en rojo sólido, a la derecha.

import { cn } from "@/lib/comun/utils";
import { BOTON_PELIGRO, BOTON_SECUNDARIO, CHICO } from "./botones";

export function FranjaConfirmar({
  texto,
  detalle,
  si,
  no = "Seguir aquí",
  onSi,
  onNo,
  className,
}: {
  texto: string;
  /** Qué se pierde, en una línea («No se han leído todavía. Si sales, se pierden.»). */
  detalle?: string;
  /** El que pierde algo («Descartar», «Borrar»). */
  si: string;
  /** El que vuelve a donde estaba. */
  no?: string;
  onSi: () => void;
  onNo: () => void;
  className?: string;
}) {
  return (
    <div
      role="alertdialog"
      aria-label={texto}
      className={cn(
        "flex flex-col gap-3 rounded-tarjeta bg-card p-3.5 shadow-[inset_4px_0_0_var(--danger),0_0_0_1px_var(--border),0_8px_24px_rgb(179_38_30/0.12)]",
        className,
      )}
    >
      <p className="flex flex-col gap-0.5">
        <span className="text-base font-extrabold text-danger">{texto}</span>
        {detalle ? <span className="text-[13px] font-medium text-muted">{detalle}</span> : null}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onNo} className={cn(BOTON_SECUNDARIO, CHICO)}>
          {no}
        </button>
        <button type="button" onClick={onSi} className={cn(BOTON_PELIGRO, CHICO)}>
          {si}
        </button>
      </div>
    </div>
  );
}
