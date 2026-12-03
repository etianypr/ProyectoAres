"use client";

// Los números que cuentan hasta su valor (spec 050, «Día finalizado» y «Estadísticas»; dueño,
// 2026-12-01). Una vez al aparecer, ~0,9 s y con la misma curva que la barra que se llena, para
// que número y barra lleguen juntos (regla de motion-studio). Con «reducir movimiento», el valor
// en el primer cuadro. Solo en pantallas sin cámara: cada cuadro redibuja.

import { useEffect, useState } from "react";

export const MS_CUENTA = 900;

/** El valor a mostrar a la fracción `t` (0–1) del tiempo, con easeOutCubic. Puro. */
export function cuentaEn(t: number, hasta: number): number {
  const x = Math.min(1, Math.max(0, t));
  return Math.round(hasta * (1 - Math.pow(1 - x, 3)));
}

function sinMovimiento(): boolean {
  return typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export function useCuenta(valor: number, ms: number = MS_CUENTA): number {
  const [mostrado, setMostrado] = useState(0);
  useEffect(() => {
    let cuadro = 0;
    const inicio = performance.now();
    const duracion = sinMovimiento() ? 0 : ms;
    const paso = (ahora: number) => {
      const t = duracion === 0 ? 1 : (ahora - inicio) / duracion;
      setMostrado(cuentaEn(t, valor));
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [valor, ms]);
  return mostrado;
}
