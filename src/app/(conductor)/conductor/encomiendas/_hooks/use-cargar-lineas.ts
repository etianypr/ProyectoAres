"use client";

// «Crear N pedidos» y lo que sigue (crear, ubicar, IA), con su corte y su
// deshacer (spec 033). La lógica está en lib/encomiendas/local/cargar-lineas.ts;
// acá, el estado de la pantalla. Spec 038: mientras se revisan las líneas, OSM se
// va adelantando (use-adelanto-osm.ts).

import { useEffect, useMemo, useRef, useState } from "react";
import type { LineaGuia } from "@/lib/encomiendas/lectura/guia";
import { lineasParaCrear } from "@/lib/encomiendas/lectura/telefono-linea";
import { deshacerCarga, type LineaParaCrear, type OrigenCarga } from "@/lib/encomiendas/local/almacen";
import { cargarLineasGuia, type ResumenCarga } from "@/lib/encomiendas/local/cargar-lineas";
import { contarDirecciones, type AvisoDireccion } from "@/lib/encomiendas/local/ubicar-carga";

/** Cuántas direcciones se ven en «En vivo». */
const EN_VIVO = 8;
import type { FinGuia } from "../_componentes/fin-guia";
import { useAdelantoOsm } from "./use-adelanto-osm";

/** «Listo» sin una carga detrás: nada que deshacer, sin propuestas en memoria (las guardadas
 *  en los pedidos las lee fin-guia.tsx). */
const RESUMEN_VACIO: ResumenCarga = {
  ids: [],
  ubicados: 0,
  yaEstaban: 0,
  sinUbicar: [],
  sinSenal: false,
  cortado: false,
  ia: null,
  sinArreglo: 0,
  propuestas: [],
};

export function useCargarLineas({
  fecha,
  lecturaIA,
  onCreados,
  revisando = null,
  reanudar = false,
}: {
  fecha: string;
  lecturaIA: boolean;
  onCreados: () => void;
  /** Las líneas que el conductor está revisando (paso 2), o null: se adelanta OSM (spec 038). */
  revisando?: LineaGuia[] | null;
  /** Abre en «Listo», sin carga nueva: los lugares por resolver que quedaron (spec 050). */
  reanudar?: boolean;
}) {
  const [fin, setFin] = useState<FinGuia | null>(() => (reanudar ? { tipo: "listo", ...RESUMEN_VACIO } : null));
  const cortar = useRef<AbortController | null>(null);
  // Cerrar la ventana a la fuerza (otra pantalla) corta lo que esté en curso.
  useEffect(() => () => cortar.current?.abort(), []);
  // La misma dirección que tendrá cada pedido (lineasParaCrear, como crear()), y solo mientras
  // no se está creando ni mirando el resultado.
  const destinos = useMemo(() => (revisando && !fin ? lineasParaCrear(revisando).map((l) => l.destino) : null), [revisando, fin]);
  const pararAdelanto = useAdelantoOsm(destinos);

  /** Crea, ubica y corrige. Devuelve el error a mostrar, o null. */
  async function crear(
    lineas: LineaParaCrear[],
    opciones: { folio: string | null; origen: Extract<OrigenCarga, "guia_ia" | "guia_foto" | "guia_pegada"> },
  ): Promise<string | null> {
    // Lo adelantado ya quedó en la caché; lo que estaba en la fila sale para que la carga pase.
    pararAdelanto();
    const control = new AbortController();
    cortar.current = control;
    // Cuánto falta, con el ritmo de la fase en curso, y la lista «En vivo» con sus cifras
    // (spec 050, V2G9). La lista guarda la última vez de cada dirección; se muestra lo reciente.
    let fase = { tipo: "ubicando", desde: Date.now() };
    let avance: Extract<FinGuia, { hechos: number }> = { tipo: "ubicando", hechos: 0, total: lineas.length, quedan: null };
    const vivas = new Map<string, AvisoDireccion>();
    const mostrar = () => setFin({ ...avance, enVivo: [...vivas.values()].reverse().slice(0, EN_VIVO), cuenta: contarDirecciones(vivas.values()) });
    mostrar();
    try {
      const r = await cargarLineasGuia(lineas, fecha, {
        ...opciones,
        lecturaIA,
        senal: control.signal,
        alCrear: onCreados,
        alAvanzar: (tipo, hechos, total) => {
          if (fase.tipo !== tipo) fase = { tipo, desde: Date.now() };
          const quedan = hechos >= 2 ? Math.round((((Date.now() - fase.desde) / hechos) * (total - hechos)) / 1000) : null;
          avance = { tipo, hechos, total, quedan };
          mostrar();
        },
        alDireccion: (aviso) => {
          vivas.delete(aviso.id);
          vivas.set(aviso.id, aviso);
          mostrar();
        },
      });
      onCreados();
      setFin({ tipo: "listo", ...r });
      return null;
    } catch (e) {
      setFin(null);
      return e instanceof Error ? e.message : "No se pudieron crear los pedidos.";
    } finally {
      cortar.current = null;
    }
  }

  /** «Dejar de ubicar». */
  function dejar() {
    cortar.current?.abort();
  }

  /** «Deshacer esta carga»: borra lo creado que nadie tocó. Devuelve un aviso si
   *  alguno quedó. */
  async function deshacer(): Promise<string | null> {
    pararAdelanto();
    if (fin?.tipo !== "listo") return null;
    const { quedan } = await deshacerCarga(fin.ids, fecha);
    onCreados();
    setFin(null);
    return quedan > 0 ? `${quedan} ya ${quedan === 1 ? "estaba en la ruta o escaneado: se conserva" : "estaban en la ruta o escaneados: se conservan"}.` : null;
  }

  return { fin, crear, dejar, deshacer };
}
