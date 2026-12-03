// Cómo terminó el día anterior, adentro de la hoja con el día vacío (spec 027, paso 1): es
// lo único que hay para mirar antes de cargar la guía. Spec 050 (V2G1): dos tarjetas blancas
// con la cifra grande; el ✓ y el ✕ dicen cuál es cuál además del color.

import { useCuenta } from "../_hooks/use-cuenta";
import { TARJETA } from "./superficies";
import { Seccion } from "./seccion";

export function AyerHoja({ ayer }: { ayer: { entregadas: number; noEntregadas: number; deHoy?: boolean } }) {
  // Cuentan hasta su valor al aparecer (dueño, 2026-12-01).
  const entregadas = useCuenta(ayer.entregadas);
  const noEntregadas = useCuenta(ayer.noEntregadas);
  const celda = `${TARJETA} flex flex-col gap-0.5`;
  const cifra = "text-[30px] font-extrabold leading-none tabular-nums";
  const rotulo = "flex items-center gap-1 text-[13px] font-medium text-muted";
  return (
    <Seccion titulo={ayer.deHoy ? "Estadísticas de hoy" : "Estadísticas del día anterior"}>
      <div className="grid grid-cols-2 gap-2.5">
        <div className={celda}>
          <span className={cifra}>{entregadas}</span>
          <span className={rotulo}>
            <span className="text-ok">✓</span>
            {ayer.entregadas === 1 ? "entregado" : "entregados"}
          </span>
        </div>
        <div className={celda}>
          <span className={cifra}>{noEntregadas}</span>
          <span className={rotulo}>
            <span className="text-danger">✕</span>
            {ayer.noEntregadas === 1 ? "no entregado" : "no entregados"}
          </span>
        </div>
      </div>
    </Seccion>
  );
}
