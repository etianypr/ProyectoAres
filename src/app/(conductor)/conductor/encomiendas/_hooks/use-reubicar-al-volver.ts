"use client";

// «Listo» sin conexión (dueño, 2026-12-01: que se destrabe solo, sin botones). Una «Sin ubicar»
// sin opciones no deja salir de «Listo»; sin conexión no había cómo resolverla. Ahora, al
// volver la conexión (o al abrir «Listo» con ella), sus direcciones se vuelven a ubicar con lo
// mismo de la carga (ubicarCarga) y la cola se relee: lo ubicado sale, lo dudoso queda con sus
// opciones y lo que siga sin ubicar se resuelve a mano, como siempre.
//
// Cada pedido se pregunta CON conexión a lo más una vez por sesión de la app: cada vuelta gasta
// consultas de Google, y una dirección que no se encontró con conexión no aparece por insistir.

import { useEffect, useRef } from "react";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import { hayRed, ubicarCarga } from "@/lib/encomiendas/local/ubicar-carga";

const yaPreguntados = new Set<string>();
/** Cada cuánto se reintenta con la señal débil. */
const REINTENTO_MS = 60_000;

/** Los que ya se preguntaron con conexión (la carga recién hecha, sin cortarse por la señal). */
export function marcarPreguntados(ids: string[]): void {
  for (const id of ids) yaPreguntados.add(id);
}

export function useReubicarAlVolver({
  activo,
  sinPunto,
  conPunto,
  alUbicar,
}: {
  activo: boolean;
  /** Los pedidos de la cola de «Listo» sin punto (y sin propuesta de la IA por confirmar). */
  sinPunto: Pedido[];
  /** Los del día con punto: dicen en qué zona anda la ruta (calles repetidas, spec 035). */
  conPunto: Pedido[];
  /** Terminó una vuelta: releer la cola. */
  alUbicar: () => void;
}) {
  const datos = useRef({ sinPunto, conPunto, alUbicar });
  useEffect(() => {
    datos.current = { sinPunto, conPunto, alUbicar };
  });

  useEffect(() => {
    if (!activo) return;
    const control = new AbortController();
    let enCurso = false;
    const intentar = async () => {
      if (enCurso || control.signal.aborted || !hayRed()) return;
      const pendientes = datos.current.sinPunto.filter((p) => !yaPreguntados.has(p.id));
      if (pendientes.length === 0) return;
      enCurso = true;
      try {
        const puntosDelDia = datos.current.conPunto.flatMap((p) => (p.lat != null && p.lng != null ? [{ lat: p.lat, lng: p.lng }] : []));
        const r = await ubicarCarga(pendientes, { senal: control.signal, puntosDelDia, soloSiSigue: true });
        if (control.signal.aborted) return;
        // Cortada por la señal no se sabe cuáles respondieron: solo cuentan los ubicados, y
        // los demás vuelven a intentarse con la próxima conexión.
        const sinUbicar = new Set(r.sinUbicar);
        marcarPreguntados(pendientes.filter((p) => !r.sinSenal || !sinUbicar.has(p.id)).map((p) => p.id));
        datos.current.alUbicar();
      } catch {
        // Un error de la base: la próxima conexión lo vuelve a intentar.
      } finally {
        enCurso = false;
      }
    };
    const alVolver = () => document.visibilityState === "visible" && void intentar();
    void intentar();
    window.addEventListener("online", intentar);
    document.addEventListener("visibilitychange", alVolver);
    // Con la señal débil el navegador no pasa por «sin conexión» y el evento no llega: cada
    // minuto, mientras quede alguno sin intentar (si no queda, no consulta nada).
    const reloj = setInterval(() => void intentar(), REINTENTO_MS);
    return () => {
      control.abort();
      clearInterval(reloj);
      window.removeEventListener("online", intentar);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [activo]);
}
