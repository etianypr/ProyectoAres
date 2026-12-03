"use client";

// Leer las fotos de la guía con su avance y «Cancelar lectura» (spec 050, diseño del dueño,
// V2G4: «18 líneas leídas», la barra y «Foto 2 de 3»). Sale de cargar-guia.tsx (A7). La
// lectura es la de siempre (leerFotosGuia); cancelar corta las consultas en curso y las fotos
// quedan para volver a leerlas.

import { useEffect, useRef, useState } from "react";
import { LecturaCancelada, leerFotosGuia, type AvanceLectura } from "@/lib/encomiendas/local/lectura-cliente";
import type { LecturaFoto } from "@/lib/encomiendas/local/lectura-cliente";

export function useLeerFotos({
  lecturaIA,
  onLeida,
  onError,
}: {
  lecturaIA: boolean;
  onLeida: (lectura: LecturaFoto) => void;
  onError: (mensaje: string | null) => void;
}) {
  const [leyendo, setLeyendo] = useState(false);
  const [avance, setAvance] = useState<AvanceLectura | null>(null);
  const corte = useRef<AbortController | null>(null);
  // Cerrar la ventana a la fuerza corta lo que esté en curso.
  useEffect(() => () => corte.current?.abort(), []);

  async function leer(archivos: File[]) {
    if (archivos.length === 0) return;
    const control = new AbortController();
    corte.current = control;
    setLeyendo(true);
    setAvance({ foto: 1, de: archivos.length, lineas: 0 });
    onError(null);
    try {
      const r = await leerFotosGuia(archivos, { ia: lecturaIA, senal: control.signal, alAvanzar: setAvance });
      if (!control.signal.aborted) onLeida(r);
    } catch (e) {
      // Cancelar no es un error: las fotos quedan y se vuelve a la cámara.
      if (!(e instanceof LecturaCancelada) && !control.signal.aborted) {
        onError(e instanceof Error ? e.message : "No se pudo leer la foto.");
      }
    } finally {
      if (corte.current === control) corte.current = null;
      setLeyendo(false);
      setAvance(null);
    }
  }

  return { leyendo, avance, leer, cancelar: () => corte.current?.abort() };
}
