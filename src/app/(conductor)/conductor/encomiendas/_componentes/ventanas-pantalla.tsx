"use client";

// Las ventanas que se abren ENCIMA de la pantalla del conductor —el menú, cargar la
// guía, el escáner, buscar por OF o dirección y el cierre del día— y su estado (sale de
// pantalla.tsx, spec 002 T037). La de "ahora carga el auto" se fue con la spec
// 027: lo pide la cabecera de la hoja.

import { useEffect, useRef, useState } from "react";
import { avanceCarga, fechasConDatos, leerBorradorGuia, leerCola, leerDias, type Pedido, type ResumenDia } from "@/lib/encomiendas/local/almacen";
import { sinEnviarPorFecha } from "@/lib/encomiendas/local/dias-del-menu";
import { enModoPrueba } from "@/lib/encomiendas/local/modo-prueba";
import type { PropuestaRuta } from "@/lib/encomiendas/local/generar-ruta";
import { problemasDelPedido, vuelveAListo } from "@/lib/encomiendas/problemas";
import type { DiaEnCurso, Parada } from "../_hooks/use-dia-trabajo";
import type { NuevoDesde } from "../_hooks/use-pedido-form";
import type { useCierreDia } from "../_hooks/use-cierre-dia";
import { Accesibilidad } from "./accesibilidad";
import { Ayuda } from "./ayuda";
import type { PaqueteEsperado } from "./aviso-otra-parada";
import { BuscarPedido } from "./buscar-pedido";
import { CargarGuia } from "./cargar-guia";
import { CierreDia } from "./cierre-dia";
import { EscanerVivo } from "./escaner-vivo";
import { GenerarRutaLocal } from "./generar-ruta-local";
import { MenuLateral } from "./menu-lateral";

export function useVentanas(fecha: string) {
  // El cajón de la izquierda y los días que muestra. Los días se leen al abrir,
  // no al montar: es una consulta al teléfono que no hace falta para repartir, y
  // así la lista está fresca aunque el día se haya cerrado con el menú ya usado.
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [dias, setDias] = useState<ResumenDia[]>([]);
  /** Fechas con pedidos o ruta en el teléfono, y la cola por fecha (spec 033, dia-sin-cerrar). */
  const [conDatos, setConDatos] = useState<Set<string>>(new Set());
  const [sinEnviar, setSinEnviar] = useState<Map<string, number>>(new Map());
  const leerMenu = () => {
    void leerDias().then(setDias, () => {});
    void fechasConDatos().then(setConDatos, () => {});
    // En modo prueba nada se manda (enviar.ts): el menú no cuenta «sin enviar» (como tu-dia.tsx).
    void leerCola().then((cola) => setSinEnviar(enModoPrueba() ? new Map() : sinEnviarPorFecha(cola)), () => {});
  };
  const [buscando, setBuscando] = useState(false);
  // Spec 005: cargar el día desde la guía y escanear cada etiqueta.
  const [cargandoGuia, setCargandoGuia] = useState(false);
  /** Abierta en «Listo» con los lugares que quedaron por resolver (spec 050). */
  const [reanudarGuia, setReanudarGuia] = useState(false);
  /** La carga de la guía está ubicando direcciones: no se puede cerrar. */
  const [guiaOcupada, setGuiaOcupada] = useState(false);
  // Con una guía leída y sin crear (la app se cerró a medias), al abrir se vuelve
  // a «Cargar la guía» en el mismo paso (dueño, 2026-11-13; use-borrador-guia.ts).
  useEffect(() => {
    let vigente = true;
    leerBorradorGuia(fecha)
      .then((b) => {
        if (vigente && b && (b.lineas.length > 0 || b.texto.trim() !== "")) setCargandoGuia(true);
      })
      .catch(() => null);
    return () => {
      vigente = false;
    };
  }, [fecha]);
  const [escaneando, setEscaneando] = useState(false);
  /** Escaneando desde la parada: el paquete que se espera (spec 033, escanear-parada). */
  const [esperado, setEsperado] = useState<PaqueteEsperado | null>(null);
  /** Lo que pasó con el pedido agregado desde el escáner, a la vista al volver a él. */
  const [avisoEscaner, setAvisoEscaner] = useState<string | null>(null);
  /** Cómo se usa la app (ver ayuda.tsx). */
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  /** Menú → Accesibilidad (accesibilidad.tsx). */
  const [accesibilidadAbierta, setAccesibilidadAbierta] = useState(false);

  return {
    menuAbierto,
    setMenuAbierto,
    dias,
    conDatos,
    sinEnviar,
    releerMenu: leerMenu,
    abrirMenu: () => {
      setMenuAbierto(true);
      leerMenu();
    },
    buscando,
    setBuscando,
    cargandoGuia,
    reanudarGuia,
    setCargandoGuia: (abierta: boolean) => {
      setCargandoGuia(abierta);
      if (!abierta) setReanudarGuia(false);
    },
    /** Spec 050: «Cargar guía» directo en «Listo». */
    reanudarCarga: () => {
      setReanudarGuia(true);
      setCargandoGuia(true);
    },
    guiaOcupada,
    setGuiaOcupada,
    escaneando,
    setEscaneando: (abierto: boolean) => {
      setEsperado(null);
      setAvisoEscaner(null);
      setEscaneando(abierto);
    },
    /** De «Agregar como pedido» (guardado o cerrado) se vuelve a cargar el vehículo (2026-12-02). */
    volverAEscanear: (aviso: string | null) => {
      setEsperado(null);
      setAvisoEscaner(aviso);
      setEscaneando(true);
    },
    avisoEscaner,
    esperado,
    escanearParada: (p: Parada) => {
      setEsperado({ pedidoId: p.pedido.id, secuencia: p.secuencia, of: p.pedido.of });
      setEscaneando(true);
    },
    ayudaAbierta,
    setAyudaAbierta,
    accesibilidadAbierta,
    setAccesibilidadAbierta,
  };
}

export type Ventanas = ReturnType<typeof useVentanas>;

export function VentanasPantalla({
  ventanas: v,
  fecha,
  lecturaIA,
  nombreConductor,
  dia,
  cierreDia,
  onNuevoPedido,
  avisar,
  direccionEmpresa,
  onPropuesta,
  onResolver,
  onEditar,
}: {
  ventanas: Ventanas;
  fecha: string;
  lecturaIA: boolean;
  nombreConductor: string;
  dia: DiaEnCurso;
  cierreDia: ReturnType<typeof useCierreDia>;
  /** Abrir un pedido nuevo con lo leído por el escáner (una OF que no está en el día) o con la
   *  OF que se buscó y no está. */
  onNuevoPedido: (desde: NuevoDesde) => void;
  /** El aviso de abajo («Agregado · parada 12»). */
  avisar: (texto: string) => void;
  /** Para armar la ruta al terminar de cargar la guía (spec 027). */
  direccionEmpresa: string | null;
  onPropuesta: (propuesta: PropuestaRuta) => void;
  /** Abre de a uno los pedidos con ⚠ (useResolverProblemas). */
  onResolver: (conProblema: Pedido[]) => void;
  /** Abre el formulario de un pedido (spec 033: la fila de «Buscar por OF» y
   *  «Corregir» en el resumen de la guía). */
  onEditar: (pedido: Pedido) => void;
}) {
  const conProblema = dia.pedidos.filter((p) => p.resultado === "pendiente" && problemasDelPedido(p).length > 0);
  // Spec 050 (dueño, 2026-11-30): Cargar guía resuelve todos los lugares en duda. Si quedaron
  // (se salió de la app a medias) y no hay ruta, vuelve a abrir en «Listo».
  const volverAListo = !dia.cargando && vuelveAListo(dia.pedidos, dia.ruta != null);
  const { cargandoGuia, reanudarCarga } = v;
  // Una vez por apertura de la app: si volviera cada vez que se cierra, tapaba la ruta propuesta
  // (sin ruta guardada todavía) y no dejaba salir sin conexión con «Sin ubicar» (revisión 2026-12-01).
  const reabierta = useRef(false);
  useEffect(() => {
    if (!volverAListo || cargandoGuia || reabierta.current) return;
    reabierta.current = true;
    reanudarCarga();
  }, [volverAListo, cargandoGuia]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {v.menuAbierto ? (
        <MenuLateral
          nombreConductor={nombreConductor}
          dias={v.dias}
          conDatos={v.conDatos}
          sinEnviar={v.sinEnviar}
          onReintentar={dia.intentar}
          enviando={dia.enviando}
          onReleer={v.releerMenu}
          fechaActiva={fecha}
          onCerrar={() => v.setMenuAbierto(false)}
          onBuscar={() => {
            v.setMenuAbierto(false);
            v.setBuscando(true);
          }}
          onAyuda={() => {
            v.setMenuAbierto(false);
            v.setAyudaAbierta(true);
          }}
          onAccesibilidad={() => {
            v.setMenuAbierto(false);
            v.setAccesibilidadAbierta(true);
          }}
        />
      ) : null}

      {v.cargandoGuia ? (
        <CargarGuia
          fecha={fecha}
          reanudar={v.reanudarGuia}
          lecturaIA={lecturaIA}
          onOcupado={v.setGuiaOcupada}
          onCerrar={() => v.setCargandoGuia(false)}
          onCreados={() => void dia.recargar()}
          onAyuda={() => v.setAyudaAbierta(true)}
          onCorregir={(id) => {
            // El formulario va en la hoja, debajo de esta ventana: se cierra primero.
            const pedido = dia.pedidos.find((p) => p.id === id);
            if (!pedido) return;
            v.setCargandoGuia(false);
            onEditar(pedido);
          }}
          armar={() => (
            <GenerarRutaLocal
              fecha={fecha}
              direccionEmpresa={direccionEmpresa}
              conProblema={conProblema.length}
              sinDesde
              onResolver={() => {
                v.setCargandoGuia(false);
                onResolver(conProblema);
              }}
              onPropuesta={(p) => {
                v.setCargandoGuia(false);
                onPropuesta(p);
              }}
            />
          )}
        />
      ) : null}

      {/* Spec 028: la cámara de ARES en vivo, el único escáner de etiquetas (el de Google
          salió: dueño, 2026-12-02). Sin cámara se ingresa la OF ahí mismo. */}
      {v.escaneando ? (
        <EscanerVivo
          fecha={fecha}
          esperado={v.esperado}
          aviso={v.avisoEscaner}
          avance={avanceCarga(dia.pedidos)}
          onCerrar={() => v.setEscaneando(false)}
          onCambio={() => void dia.recargar()}
          onAgregarPedido={(e) => {
            v.setEscaneando(false);
            onNuevoPedido({ etiqueta: e });
          }}
        />
      ) : null}

      {v.buscando ? (
        <BuscarPedido
          pedidos={dia.pedidos}
          secuenciaDe={new Map(dia.paradas.map((p) => [p.pedido.id, p.secuencia] as const))}
          fecha={fecha}
          hayRuta={dia.ruta != null && dia.ruta.cierre == null}
          onCerrar={() => v.setBuscando(false)}
          onAbrir={(p) => {
            v.setBuscando(false);
            onEditar(p);
          }}
          onNuevoConOf={(of) => {
            v.setBuscando(false);
            onNuevoPedido({ of });
          }}
          onAgregado={(aviso) => {
            v.setBuscando(false);
            void dia.recargar();
            avisar(aviso);
          }}
        />
      ) : null}

      {v.ayudaAbierta ? <Ayuda onCerrar={() => v.setAyudaAbierta(false)} /> : null}
      {v.accesibilidadAbierta ? <Accesibilidad onCerrar={() => v.setAccesibilidadAbierta(false)} /> : null}

      {cierreDia.pendiente ? (
        <CierreDia
          cierre={cierreDia.pendiente}
          borrando={cierreDia.borrando}
          error={cierreDia.error}
          onConfirmar={() => void cierreDia.confirmar()}
        />
      ) : null}
    </>
  );
}
