"use client";

// «Pega el texto de la guía» (V2G6, spec 050): el texto copiado con Google Lens, con cuántos
// pedidos trae a la vista antes de leerlo, en el renglón de la etiqueta. El campo llena el alto.
// Sin «Volver»: a las fotos o a lo leído se vuelve tocando su paso arriba. Sale de
// cargar-guia.tsx (A7).

import { Check } from "lucide-react";
import { CampoArea } from "@/components/ui/campo";
import { FICHA_SOLIDA_OK } from "./fichas";
import { plural } from "./pie-guia";

export function PegarGuia({
  texto,
  enTexto,
  onTexto,
}: {
  texto: string;
  /** Los pedidos que trae el texto (leerGuia). */
  enTexto: number;
  onTexto: (texto: string) => void;
}) {
  return (
    <CampoArea
      etiqueta="Texto de la guía"
      extraFin={
        enTexto > 0 ? (
          <span className={FICHA_SOLIDA_OK}>
            <Check className="h-4 w-4" />
            {plural(enTexto, "pedido detectado", "pedidos detectados")}
          </span>
        ) : null
      }
      value={texto}
      onChange={(e) => onTexto(e.target.value)}
      cajaClassName="min-h-[220px] flex-1 rounded-2xl [&>div]:flex [&>div]:h-full [&>div]:flex-col"
      className="mt-1.5 flex-1 font-mono text-[13px] font-normal leading-[1.7]"
    />
  );
}
