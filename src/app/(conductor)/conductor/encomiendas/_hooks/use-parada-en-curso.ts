"use client";

// La parada activa con todo lo que la rodea: sus acciones (use-acciones-parada.ts),
// en qué paso está, las paradas en su mismo punto y lo que hace cada botón, para
// la tarjeta y la burbuja por igual (sale de pantalla.tsx, spec 033). Un toque muy
// pegado a un cambio de parada se ignora (use-guarda-toque.ts).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { alIrAlFondo, alVolverAPrimerPlano } from "@/lib/nativo/entorno";
import { narrar } from "@/lib/nativo/narrador";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import { minutoDelDia } from "@/lib/encomiendas/local/planificar";
import { atenderBoton, type AccionesParada, type ExtraBotones, type IdBoton } from "./botones-parada";
import { celebrarCierre, type CierreParada } from "./celebrar";
import type { DiaEnCurso, Parada } from "./dia-trabajo-tipos";
import { bloquesPorDelante, faseDeParada } from "./fase-parada";
import { fraseNarrador } from "./frase-narrador";
import { paradasJuntas } from "./misma-direccion";
import { useAccionesParada } from "./use-acciones-parada";
import { useGuardaToque } from "./use-guarda-toque";

export function useParadaEnCurso({
  dia,
  fecha,
  onEditar,
  onEscanear,
}: {
  dia: DiaEnCurso;
  fecha: string;
  onEditar: (pedido: Pedido) => void;
  /** Escanear la etiqueta de ESTA parada (spec 033, escanear-parada). */
  onEscanear: (parada: Parada) => void;
}) {
  const { paradas, activa: laActiva } = dia;
  const juntas = useMemo(() => paradasJuntas(paradas, laActiva), [paradas, laActiva]);
  // Spec 050 (diseño del dueño, P8): con varios pedidos en el mismo punto van en un carrusel, y
  // los botones van al que se ve; al marcarlo sale del carrusel (deja de estar pendiente) y queda
  // el que sigue. Reemplaza «Los 2 / Solo este». Si el que se veía ya no está, vuelve la activa.
  const [visibleId, setVisibleId] = useState<string | null>(null);
  // Al irse a Google Maps la burbuja muestra la activa: sus botones tienen que ir a esa, no a la
  // que quedó a la vista en el carrusel (revisión 2026-12-01). Al volver, vuelve la que se veía:
  // una llamada o el bloqueo también pausan ARES, y el verde marcaba otro
  // pedido del mismo punto. Si ya no está en la parada, queda la activa.
  const vistoRef = useRef<string | null>(null);
  const antesDelFondo = useRef<string | null>(null);
  useEffect(() => {
    vistoRef.current = visibleId;
  }, [visibleId]);
  useEffect(() => {
    const soltarFondo = alIrAlFondo(() => {
      antesDelFondo.current = vistoRef.current;
      setVisibleId(null);
    });
    const soltarVuelta = alVolverAPrimerPlano(() => {
      if (antesDelFondo.current) setVisibleId(antesDelFondo.current);
      antesDelFondo.current = null;
    });
    return () => {
      soltarFondo();
      soltarVuelta();
    };
  }, []);
  const grupo = useMemo(() => (laActiva ? [laActiva, ...juntas] : []), [laActiva, juntas]);
  const activa = grupo.find((p) => p.pedido.id === visibleId) ?? laActiva;

  // El narrador (dueño, 2026-12-02): cerrada una parada, dice la que sigue. El día se recarga
  // después de guardar, a veces antes y a veces después de que llega `alCerrar`: se espera a que
  // la activa deje de ser una de las cerradas. Sin una que siga (ruta completada), no dice nada.
  const cerradasRef = useRef<Set<string> | null>(null);
  const activaRef = useRef(laActiva);
  const narrarSiCambio = useCallback((actual: Parada | null) => {
    const cerradas = cerradasRef.current;
    if (!cerradas || (actual && cerradas.has(actual.pedido.id))) return;
    cerradasRef.current = null;
    const frase = actual ? fraseNarrador(actual.pedido) : null;
    if (frase) narrar(frase);
  }, []);
  useEffect(() => {
    activaRef.current = laActiva;
    narrarSiCambio(laActiva);
  }, [laActiva, narrarSiCambio]);
  const alCerrar = (cierre: CierreParada, pedidoIds: string[]) => {
    celebrarCierre(cierre);
    cerradasRef.current = new Set(pedidoIds);
    narrarSiCambio(activaRef.current);
  };

  const ap = useAccionesParada({ dia, activa, fecha, juntas: [], alCerrar });
  const fase = faseDeParada(activa, ap);
  const pendientes = paradas.filter((p) => p.pedido.resultado === "pendiente").length;
  const extra: ExtraBotones = { pendientes, bloques: bloquesPorDelante(minutoDelDia()), juntas: juntas.length };

  const acciones: AccionesParada = {
    llamar: () => activa && ap.onLlamar(activa),
    escanear: () => activa && onEscanear(activa),
    editar: () => activa && onEditar(activa.pedido),
    finalizar: () => void ap.onPedidoFinalizado(),
    noSePudo: () => activa && ap.setDandoResultadoDe(activa.pedido.id),
    salida: (salida) => void ap.onSalida(salida),
    otraHora: () => activa && ap.setEligiendoHoraDe(activa.pedido.id),
    hora: (bloqueId) => void ap.onHora(bloqueId),
    todos: () => void ap.onPedidoFinalizado(true),
    soloEste: () => void ap.onPedidoFinalizado(false),
    volver: () => {
      // De los bloques se vuelve a las salidas; de lo demás, a la parada.
      if (ap.eligiendoHoraDe) return ap.setEligiendoHoraDe(null);
      ap.setJuntasDe(null);
      ap.setDandoResultadoDe(null);
    },
    deshacer: () => void ap.onDeshacer(),
  };

  // Spec 033, nuevo-doble-toque: la parada (o su paso) recién cambiada no
  // atiende el toque que venía para la anterior.
  const vale = useGuardaToque(`${activa?.pedido.id ?? ""}:${fase}`);
  const onBoton = (id: IdBoton) => {
    if (vale(id)) atenderBoton(id, acciones);
  };

  return { ...ap, juntas, grupo, enFoco: activa, verPedido: setVisibleId, fase, extra, acciones, onBoton };
}
