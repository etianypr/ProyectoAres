"use client";

// Mapa de navegación del conductor, con MapLibre GL JS (spec 019; antes Mapbox GL
// JS, que cobra pasado lo gratis) y el mapa de OpenFreeMap: easeTo() desplaza, gira e
// inclina en UNA sola animación sobre la placa de video, y las etiquetas de calle
// se quedan derechas (con Leaflet el giro era un complemento que peleaba con el
// arrastre y el zoom).

import { useEffect, useMemo, useRef, useState } from "react";
import { LngLatBounds, Map as MapaGL, Popup, type GeoJSONSource, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Trazado } from "@/lib/geo/coordenada";
import { FUENTE_DIA, FUENTE_NAV, FUENTE_PREVIA, agregarLineas, resaltarCalles, linea, soportaWebGL, ajustarEstilo } from "./estilo";
import { crearMapa } from "./crear-mapa";
import { prepararWorkerMapa } from "@/lib/geo/worker-mapa";
import { agruparPorLugar, contenidoGlobo, type LugarMapa } from "./marcadores-dom";
import { agregarParadas, datosParadas, fuentesDelTema, lugarTocado, ponerParadas } from "./capa-paradas";
import type { PreviaRuta, PuntoMapa, Ubicacion } from "./tipos";
import { useCamaraNavegacion } from "./use-camara";
import { useEncuadrePropuesta } from "./use-encuadre-propuesta";
import { usePinActiva } from "./use-pin-activa";
import { useMarcadorConductor } from "./use-marcador-conductor";
import { crearGestos } from "./gestos";

// Piezas: tipos.ts (lo que recibe), estilo.ts, camara.ts, marcadores-dom.ts
// (spec 002 T038), capa-paradas.ts (las paradas, dibujadas por el mapa).
export type { PreviaRuta, PuntoMapa, Ubicacion } from "./tipos";

/** Zoom mínimo al ir a una parada cercana: se ven la calle y las de al lado. */
const ZOOM_ENFOQUE = 16.5;

export function RutaMapa({
  puntos,
  miUbicacion,
  rumbo,
  rumboBrujula,
  claveDestino,
  destino = null,
  trazado,
  geometriaNavegacion,
  previa,
  central,
  siguiendo,
  onArrastre,
  enfoque = null,
  encuadre = null,
  reencuadre = 0,
}: {
  puntos: PuntoMapa[];
  /** Posición GPS actual del conductor (ver useUbicacionActual) — mientras
   *  "siguiendo" esté activo, centra el mapa en modo navegación (como Google
   *  Maps/Waze); no afecta el orden de las paradas. */
  miUbicacion?: Ubicacion | null;
  /** Hacia dónde va el conductor, en grados horarios desde el norte: con esto se
   *  GIRA el mapa para que esa dirección quede siempre "arriba", y se orienta
   *  la flecha del punto. Sale del camino que viene por delante en la ruta (ver
   *  rumboDelCamino) y, si no hay ruta, del rumbo del GPS. */
  rumbo?: number | null;
  /** Hacia dónde APUNTA el teléfono (ver useBrujula). Solo orienta el haz del
   *  punto con el mapa suelto; nunca gira el mapa —la brújula se mueve con la
   *  mano y giraría la vista con el teléfono, no con el auto. */
  rumboBrujula?: number | null;
  /** Identifica la parada a la que se está yendo. Cuando cambia —se terminó una
   *  entrega y arrancó el tramo siguiente— el mapa vuelve a acomodarse al
   *  camino nuevo: centro, zoom, inclinación y orientación. */
  claveDestino?: string | null;
  /** La parada activa: cerca, el mapa se acerca para la llegada (camara.ts). */
  destino?: { lat: number; lng: number } | null;
  /** Trazado de la ruta completa del día ([lng, lat]): apagado, de referencia. */
  trazado?: Trazado | null;
  /** Trazado desde la posición actual hasta la parada activa (ver
   *  use-hacia-parada.ts): esta es la línea que el conductor tiene que seguir
   *  ahora, así que va destacada por encima de la anterior. La cámara la encuadra
   *  (spec 047). */
  geometriaNavegacion?: Trazado | null;
  /** Ruta propuesta a la vista (PreviaRuta): reemplaza los marcadores del día. */
  previa?: PreviaRuta | null;
  /** La central, de donde sale y adonde vuelve la ruta: una C (terreno 2026-10-28). */
  central?: { lat: number; lng: number } | null;
  /** Modo navegación: el mapa sigue y orienta según la ubicación del conductor.
   *  El estado vive en el componente padre porque el botón para retomarlo
   *  también (ver controles-mapa.tsx). */
  siguiendo: boolean;
  /** Movió el mapa a mano (arrastrar, pellizcar, la rueda…): deja de seguirlo hasta que toque «Centrar». */
  onArrastre: () => void;
  /** Una parada cercana que el conductor tocó en su lista (spec 023): el mapa va
   *  a ella. `clave` cambia en cada toque, para volver aunque sea la misma. */
  enfoque?: { lat: number; lng: number; clave: number; arriba?: boolean } | null; // arriba: sobre el panel (033)
  /** Lo que tapan el carril de arriba y la hoja cerrada (px). Con una parada
   *  activa, seguir encuadra el auto y la parada (dueño, 2026-11-16; camara.ts). */
  encuadre?: { arriba: number; abajo: number } | null;
  /** Cada toque de «Centrar»: con la ruta propuesta (spec 050, O7) la encuadra entera otra vez y,
   *  siguiendo, vuelve a entrar al modo navegación aunque ya estuviera (2026-12-02). */
  reencuadre?: number;
}) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<MapaGL | null>(null);
  // El estilo se carga de forma ASÍNCRONA y hasta que termine no se pueden
  // agregar fuentes ni capas. Sin avisar por estado, los efectos que dibujan
  // encima corrían una sola vez, encontraban el mapa sin estilo, se iban sin
  // hacer nada y nunca volvían: el mapa quedaba vacío para siempre.
  const [mapaListo, setMapaListo] = useState(false);
  const [soportaMapa] = useState(soportaWebGL);
  // El worker del mapa se lee de la copia antes de crear el mapa: sin conexión, el que
  // crea MapLibre no arrancaba (lib/geo/worker-mapa.ts).
  const [workerListo, setWorkerListo] = useState(false);
  useEffect(() => {
    let vigente = true;
    void prepararWorkerMapa().then(() => vigente && setWorkerListo(true));
    return () => {
      vigente = false;
    };
  }, []);

  const entroModoNavegacionRef = useRef(false);
  /** A qué parada se acomodó la vista por última vez. null = todavía a
   *  ninguna, así que en cuanto se conozca el rumbo hay que acomodarse. */
  const claveOrientadaRef = useRef<string | null>(null);
  const encuadreInicialRef = useRef(false);
  /** Ya se centró en la ubicación del conductor por no haber nada más que mostrar.
   *  Es un ref aparte del de arriba a propósito: centrarse en el punto NO gasta
   *  el encuadre de la ruta, así que cuando aparezcan las paradas el mapa las
   *  encuadra igual. */
  const centradoEnMiRef = useRef(false);
  const usuarioMovioRef = useRef(false);
  // El conductor tiene el mapa en la mano (dedo, mouse o rueda; gestos.ts): la cámara no toca la
  // vista hasta que suelte, o el movimiento por GPS corta el gesto.
  // Una sola vez (no en cada dibujo, que es cada lectura del GPS); es un ref para use-camara.
  const [gestosRef] = useState(() => ({ current: crearGestos() }));
  const marcadorUbicacionRef = useRef<Marker | null>(null);
  /** El cuadro de animación del punto en curso (ver deslizarMarcador). */
  const cuadroMarcadorRef = useRef<number | null>(null);
  /** Los lugares dibujados: al tocar uno se abre su globo. */
  const lugaresRef = useRef<LugarMapa[]>([]);
  /** Si lo dibujado era una ruta propuesta: al aparecer una, sus puntos entran. */
  const eraPreviaRef = useRef(false);
  // El handler de arrastre se registra una sola vez, al crear el mapa, así
  // que lee la última versión del callback desde un ref en vez de quedarse
  // con la primera.
  const onArrastreRef = useRef(onArrastre);

  useEffect(() => {
    onArrastreRef.current = onArrastre;
  }, [onArrastre]);

  useEffect(() => {
    const contenedor = contenedorRef.current;
    const cuadro = cuadroMarcadorRef;
    if (!contenedor || mapaRef.current || !soportaMapa || !workerListo) return;

    // El worker, el mapa guardado sin conexión y el respaldo sin estilo (crear-mapa.ts).
    const mapa = crearMapa(contenedor);
    mapaRef.current = mapa;

    mapa.on("load", () => {
      ajustarEstilo(mapa);
      resaltarCalles(mapa);

      agregarLineas(mapa);
      agregarParadas(mapa);
      // Letra del tema para las pastillas (capa-paradas.ts), con tope. allSettled: la cara
      // «… Fallback» de next/font usa Arial, que Android no trae, y rechaza con NetworkError.
      const letras = fuentesDelTema();
      void Promise.race([
        Promise.allSettled([document.fonts.load(`600 12px ${letras.cifras}`), document.fonts.load(`800 14px ${letras.texto}`)]),
        new Promise((listo) => setTimeout(listo, 1500)),
      ]).finally(() => setMapaListo(true));
    });

    // Tocar un número abre un globo con su dirección; tocar el mapa lo cierra.
    mapa.on("click", (e) => {
      const i = lugarTocado(mapa, e.point);
      const lugar = i != null ? lugaresRef.current[i] : null;
      if (!lugar) return;
      new Popup({ offset: 36, closeButton: false, maxWidth: "260px" })
        .setLngLat([lugar.lng, lugar.lat])
        .setDOMContent(contenidoGlobo(lugar))
        .addTo(mapa);
    });

    // Cualquier gesto del conductor —arrastrar, pellizcar, la rueda, doble toque, girar— suelta
    // «Centrar» y el mapa queda donde lo deja, como en Spoke y Google Maps (dueño, 2026-12-02: «si
    // tienes centrar no puedes hacer zoom ni moverte»; antes el pellizco sin parada y la rueda no lo
    // soltaban y la cámara deshacía el zoom). MapLibre trae el evento original solo cuando lo movió
    // una persona: así no se confunde con el movimiento de la cámara.
    const soltar = () => {
      usuarioMovioRef.current = true;
      onArrastreRef.current();
    };
    // Solo «movestart»: el «moveend» de la inercia de un arrastre trae el evento original y llega
    // también cuando un easeTo la corta, así que tocar «Centrar» justo después de un arrastre lo
    // volvía a apagar (revisión 2026-12-02). La rueda, cuyo «movestart» no trae el evento, va abajo.
    mapa.on("movestart", (e) => {
      if (e.originalEvent) soltar();
    });

    // Mientras el conductor tiene el mapa en la mano la cámara espera (gestos.ts): cada easeTo
    // corta el gesto en curso. Con eventos de puntero: dedo, mouse y lápiz por igual.
    const gestos = gestosRef.current;
    const alApoyar = (e: PointerEvent) => gestos.apoyar(e.pointerId, e.isPrimary);
    const alLevantar = (e: PointerEvent) => gestos.levantar(e.pointerId);
    // La rueda suelta «Centrar» desde el evento del navegador: MapLibre espera 40 ms el primer giro
    // (¿rueda o trackpad?) y su «movestart» sale sin el evento original (recorrido 2026-12-02).
    const alRodar = () => {
      gestos.rodar();
      soltar();
    };
    const alOcultar = () => {
      if (document.visibilityState !== "visible") gestos.soltarTodo();
    };
    contenedor.addEventListener("pointerdown", alApoyar, { passive: true, capture: true });
    contenedor.addEventListener("wheel", alRodar, { passive: true, capture: true });
    // En captura: un stopPropagation de React (la fila deslizable, la propuesta) no los esconde.
    window.addEventListener("pointerup", alLevantar, { passive: true, capture: true });
    window.addEventListener("pointercancel", alLevantar, { passive: true, capture: true });
    document.addEventListener("visibilitychange", alOcultar);

    // Si el contenedor mide 0x0 en el momento exacto de crear el mapa (pasa
    // seguido en Safari/iOS, que asienta el layout un poco más tarde que
    // Chrome), el mapa queda gris para siempre. Se le avisa dos veces con un
    // pequeño retraso.
    const t1 = setTimeout(() => mapa.resize(), 100);
    const t2 = setTimeout(() => mapa.resize(), 500);
    const onResize = () => mapa.resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      contenedor.removeEventListener("pointerdown", alApoyar, { capture: true });
      contenedor.removeEventListener("wheel", alRodar, { capture: true });
      window.removeEventListener("pointerup", alLevantar, { capture: true });
      window.removeEventListener("pointercancel", alLevantar, { capture: true });
      document.removeEventListener("visibilitychange", alOcultar);
      // Es el MISMO objeto ref, leído al limpiar a propósito: el cuadro en curso.
      if (cuadro.current != null) cancelAnimationFrame(cuadro.current);
      marcadorUbicacionRef.current = null;
      mapa.remove();
      mapaRef.current = null;
    };
    // gestosRef es el mismo objeto siempre (useState): no vuelve a crear el mapa.
  }, [soportaMapa, gestosRef, workerListo]);

  // Marcadores numerados de las paradas. Con una ruta propuesta a la vista se
  // dibujan LAS DE LA PROPUESTA: son otras paradas y en otro orden, y mezclarlas
  // con las de la ruta vigente daría dos números distintos sobre la misma casa.
  const puntosDibujados = previa ? previa.puntos : puntos;
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo) return;

    // Las paradas en el mismo lugar van juntas ("30·31"): si no, una tapa a la otra.
    const lugares = agruparPorLugar(puntosDibujados);
    lugaresRef.current = lugares;
    const esPrevia = previa != null;
    ponerParadas(mapa, datosParadas(lugares, esPrevia, central ?? null), esPrevia && !eraPreviaRef.current);
    eraPreviaRef.current = esPrevia;
  }, [puntosDibujados, previa, central, mapaListo]);

  // La activa encima del punto del auto (use-pin-activa.ts). Con una propuesta no hay activa.
  const lugarActiva = useMemo(
    () => (previa ? null : (agruparPorLugar(puntos).find((l) => l.puntos.some((p) => p.activa)) ?? null)),
    [puntos, previa],
  );
  usePinActiva({ mapaRef, mapaListo, lugar: lugarActiva });

  // A la parada cercana tocada (spec 023). El seguimiento ya se soltó: si no, la
  // próxima lectura del GPS traería el mapa de vuelta.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo || !enfoque) return;
    mapa.easeTo({ center: [enfoque.lng, enfoque.lat], zoom: Math.max(mapa.getZoom(), ZOOM_ENFOQUE), duration: 600, offset: [0, enfoque.arriba ? -mapa.getContainer().clientHeight / 4 : 0] });
  }, [enfoque, mapaListo]);

  // Los dos trazados. Actualizar los datos de la fuente es todo lo que hace
  // falta: no hay que crear ni destruir capas en cada cambio.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo) return;
    (mapa.getSource(FUENTE_DIA) as GeoJSONSource | undefined)?.setData(linea(trazado));
  }, [trazado, mapaListo]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo) return;
    (mapa.getSource(FUENTE_NAV) as GeoJSONSource | undefined)?.setData(
      linea(geometriaNavegacion),
    );
  }, [geometriaNavegacion, mapaListo]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo) return;
    (mapa.getSource(FUENTE_PREVIA) as GeoJSONSource | undefined)?.setData(
      linea(previa?.trazado),
    );
  }, [previa, mapaListo]);

  // La ruta propuesta, encuadrada completa (use-encuadre-propuesta.ts).
  useEncuadrePropuesta({ mapaRef, mapaListo, previa, encuadreInicialRef, reencuadre });

  // Encuadre de toda la ruta, UNA sola vez: apenas hay paradas que mostrar,
  // para no dejar el mapa clavado en el centro de respaldo (Arica) mientras no
  // haya señal de GPS. No se repite después: ni al re-dibujar, ni al dejar de
  // seguir la ubicación. Si ya se entró a modo navegación, tampoco: ahí manda
  // el GPS.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo || puntos.length === 0) return;
    if (encuadreInicialRef.current || usuarioMovioRef.current || entroModoNavegacionRef.current) {
      return;
    }
    encuadreInicialRef.current = true;

    const limites = new LngLatBounds();
    for (const p of puntos) limites.extend([p.lng, p.lat]);
    mapa.fitBounds(limites, { padding: 40, duration: 0 });
  }, [puntos, mapaListo]);

  // Sin paradas y sin propuesta no hay nada que encuadrar, y el mapa se queda en
  // el centro de respaldo mostrando Arica entera: al conductor que todavía no armó
  // la ruta —a primera hora no hay ninguna— eso no le dice nada. Con la primera
  // lectura del GPS se centra UNA vez donde está, a zoom de barrio.
  //
  // No sirve el encuadre de arriba: ese necesita paradas. Y tampoco el modo
  // navegación, que además inclinaría y giraría el mapa — esto es una vista
  // para mirar, no para manejar.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapaListo || !miUbicacion) return;
    if (puntos.length > 0 || previa) return;
    if (centradoEnMiRef.current || usuarioMovioRef.current || entroModoNavegacionRef.current) {
      return;
    }
    centradoEnMiRef.current = true;
    mapa.jumpTo({ center: [miUbicacion.lng, miUbicacion.lat], zoom: 15 });
  }, [miUbicacion, puntos, previa, mapaListo]);

  // La cámara en modo navegación (ver use-camara.ts) y el punto del conductor
  // (ver use-marcador-conductor.ts).
  useCamaraNavegacion({
    mapaRef,
    mapaListo,
    miUbicacion,
    rumbo,
    claveDestino,
    destino,
    siguiendo,
    encuadre,
    porDelante: geometriaNavegacion,
    recentrar: reencuadre,
    refs: { entroModoNavegacionRef, claveOrientadaRef, usuarioMovioRef, gestosRef },
  });
  useMarcadorConductor({
    mapaRef,
    mapaListo,
    miUbicacion,
    rumbo,
    rumboBrujula,
    siguiendo,
    marcadorUbicacionRef,
    cuadroMarcadorRef,
  });

  if (!soportaMapa) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-background p-6">
        <p className="max-w-xs text-center text-sm text-muted">Este dispositivo no puede mostrar el mapa (no admite WebGL).</p>
      </div>
    );
  }

  return <div ref={contenedorRef} className="h-full w-full" />;
}
