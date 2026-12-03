"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { HOJA, HOJA_CABECERA, TIRADOR } from "./superficies";
import { alturasHoja, MAPA_SOBRE_ALTA, nivelAlSoltar, nivelAlTocar, nivelesDe, ocultoBajoElBorde, type NivelHoja } from "../_hooks/alturas-hoja";

// ----------------------------------------------------------------------------
// La hoja deslizable, con tres alturas (spec 050, diseño del dueño, como Uber)
// ----------------------------------------------------------------------------
// Mapa a pantalla completa detrás; abajo esta hoja, que se arrastra y se ajusta a
// la altura más cercana de tres (_hooks/alturas-hoja.ts).
//
// La cabecera (blanca, con el tirador) es contenido de verdad —la parada activa y su
// botón, o el paso del día— y se arrastra entera: un toque en sus botones sigue
// siendo un toque, porque el arrastre empieza recién al mover el dedo. Se mide: la
// altura baja es justo la cabecera (con sus botones sobre crema, `AccionesHoja`), y
// la app abre en ella (dueño, 2026-11-30).
//
// La prop "vista" pone una hoja alta ENCIMA de todo (el formulario de un pedido),
// con su propia cabecera, sin desmontar la lista de abajo: al cerrarla, la lista
// está donde el conductor la dejó.

/** Lo que se mueve el dedo antes de que un toque pase a ser arrastre. */
const UMBRAL_ARRASTRE = 6;
/** Alto del tirador (relleno incluido): la vista lo deja a la vista para arrastrarla. */
const ALTO_TIRADOR = 20;

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

/** Los botones del paso, sobre crema y justo bajo la parte blanca de la cabecera (V2G1:
 *  «Cargar guía» y «Agregar pedido manualmente»). Van al final de la cabecera: cuentan para
 *  la altura baja. */
export function AccionesHoja({ children }: { children: React.ReactNode }) {
  return (
    <div data-acciones className="-mx-4 -mb-[max(0.875rem,env(safe-area-inset-bottom))] mt-3.5 flex flex-col gap-3 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[inset_0_1px_0_var(--divider)]">
      {children}
    </div>
  );
}

/** La altura en que está asentada la hoja, para lo que se arma distinto en baja (spec 050:
 *  la parada en baja muestra solo su cabecera y los botones; la foto, desde media). */
const NivelHojaContexto = createContext<NivelHoja>("media");
export const useNivelHoja = () => useContext(NivelHojaContexto);

export function BottomSheet({
  cabecera,
  vista,
  senalCerrar,
  onAltura,
  children,
}: {
  /** La parte blanca de arriba: el paso del día o la parada activa. Arrastra la hoja. */
  cabecera: React.ReactNode;
  /** Una hoja alta encima de todo (el formulario de un pedido), con su propia cabecera. */
  vista?: React.ReactNode;
  /** Cuando este valor CAMBIA (y no es null), la hoja baja: lo usa la pantalla cuando lo
   *  importante pasa a ser el mapa (al aparecer la ruta propuesta, por ejemplo). */
  senalCerrar?: unknown;
  /** El alto que se ve de la hoja, al asentarse: los controles del mapa van 20 px encima. */
  onAltura?: (px: number) => void;
  children: React.ReactNode;
}) {
  const [altoVentana, setAltoVentana] = useState(0);
  const [nivel, setNivel] = useState<NivelHoja>("baja");
  const [altoCabecera, setAltoCabecera] = useState<number | undefined>(undefined);
  const cabeceraRef = useRef<HTMLDivElement>(null);
  const [arrastre, setArrastre] = useState<number | null>(null);
  const inicio = useRef<{ y: number; x: number; nivel: NivelHoja; dy: number; movio: boolean; id: number } | null>(null);
  const ultimoArrastre = useRef(0);
  const hojaRef = useRef<HTMLDivElement>(null);

  // Alto en JS (window.innerHeight) y no con "dvh": más seguro entre las WebView que
  // lo calculan distinto, y sigue al teclado (Android achica la ventana).
  useEffect(() => {
    const medir = () => setAltoVentana(window.innerHeight);
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("orientationchange", medir);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("orientationchange", medir);
    };
  }, []);

  // La cabecera cambia de alto sola (un botón, dos, una dirección en dos renglones): se
  // observa en vez de medirse una vez, o la baja dejaría un botón cortado al cambiar de paso.
  useEffect(() => {
    const el = cabeceraRef.current;
    if (!el) return;
    const observador = new ResizeObserver(() => setAltoCabecera(el.offsetHeight));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const alturas = alturasHoja(altoVentana || 776 + MAPA_SOBRE_ALTA, altoCabecera);

  // Ajustados durante el render y no en un efecto: la hoja tiene que salir ya en su
  // altura en el mismo dibujado en que aparece la señal o la vista.
  const [senalAplicada, setSenalAplicada] = useState(senalCerrar);
  if (senalCerrar !== senalAplicada) {
    setSenalAplicada(senalCerrar);
    if (senalCerrar != null) setNivel("baja");
  }
  const hayVista = vista != null;
  const [vistaAplicada, setVistaAplicada] = useState(hayVista);
  const [nivelAntesDeVista, setNivelAntesDeVista] = useState<NivelHoja>("media");
  if (hayVista !== vistaAplicada) {
    setVistaAplicada(hayVista);
    if (hayVista) {
      setNivelAntesDeVista(nivel === "alta" ? "media" : nivel);
      setNivel("alta");
    } else setNivel(nivelAntesDeVista);
  }
  // Dos alturas que valen (dueño, 2026-11-30): cerrada y abierta (78 %), o con una vista encima
  // —lo que antes era pantalla completa— cerrada y alta.
  const niveles = nivelesDe(hayVista);
  // No en el dibujado en que la vista cambia: ahí manda la altura de antes (arriba), y esto la
  // pisaba con la abierta (revisión 2026-12-01).
  if (hayVista === vistaAplicada && !niveles.includes(nivel) && arrastre == null) {
    setNivel(niveles[1]);
  }

  const visible = arrastre ?? alturas[nivel];

  // Los controles del mapa siguen al borde también mientras se arrastra, sin volver a
  // dibujar la pantalla: leen esta variable.
  useEffect(() => {
    document.documentElement.style.setProperty("--alto-hoja", `${visible}px`);
  }, [visible]);
  useEffect(() => {
    if (arrastre == null) onAltura?.(alturas[nivel]);
  }, [arrastre, nivel, alturas.baja, alturas.media, alturas.alta, onAltura]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      inicio.current = { y: e.clientY, x: e.clientX, nivel, dy: 0, movio: false, id: e.pointerId };
    },
    [nivel],
  );

  /** Desde el contenido también se arrastra, pero solo con la lista arriba del todo: si no,
   *  el gesto es para bajar por la lista. */
  function onPointerDownContenido(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.scrollTop <= 0) onPointerDown(e);
  }

  function onPointerMove(e: React.PointerEvent) {
    const i = inicio.current;
    if (!i) return;
    const dy = e.clientY - i.y;
    if (!i.movio) {
      // Un toque o un deslizamiento de lado (el carrusel de pedidos) no mueven la hoja.
      if (Math.abs(dy) < UMBRAL_ARRASTRE || Math.abs(dy) < Math.abs(e.clientX - i.x)) return;
      i.movio = true;
      hojaRef.current?.setPointerCapture(i.id);
    }
    i.dy = dy;
    setArrastre(clamp(alturas[i.nivel] - dy, alturas.baja, alturas.alta));
  }

  function onPointerUp() {
    const i = inicio.current;
    inicio.current = null;
    // Solo `movio` (y no `arrastre` del dibujado): con un movimiento y el soltar en la misma
    // tarea, `arrastre` todavía no se veía y la hoja quedaba trabada (revisión 2026-12-01).
    if (!i?.movio) return;
    // Como Uber: más de 40 px hacia un lado pasa a la altura de al lado (alturas-hoja.ts).
    setNivel(nivelAlSoltar(i.nivel, i.dy, niveles));
    setArrastre(null);
    ultimoArrastre.current = Date.now();
  }

  /** El tirador con un toque recorre las tres alturas. El clic que llega justo después de un
   *  arrastre no cuenta. */
  function tocarTirador() {
    if (Date.now() - ultimoArrastre.current < 300) return;
    setNivel((n) => nivelAlTocar(n, niveles));
  }

  return (
    <NivelHojaContexto.Provider value={nivel}>
    <div
      ref={hojaRef}
      className={`fixed inset-x-0 bottom-0 z-hoja flex flex-col ${HOJA}`}
      style={{
        height: `${alturas.alta}px`,
        transform: `translateY(${alturas.alta - visible}px)`,
        // La curva de llegada de motion-studio (suave, sin rebote), algo más larga que antes.
        transition: arrastre != null ? "none" : "transform 0.3s var(--ease-llegada)",
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div ref={cabeceraRef} className={`shrink-0 ${HOJA_CABECERA} has-[[data-acciones]]:shadow-none`} onPointerDown={onPointerDown} style={{ touchAction: "pan-x" }}>
        <button
          type="button"
          onClick={tocarTirador}
          className="flex w-full cursor-grab justify-center pb-1 pt-2.5 active:cursor-grabbing"
          aria-label={nivel === "alta" ? "Bajar panel" : "Subir panel"}
        >
          <span className={TIRADOR} />
        </button>
        {/* El aire de abajo no es decorativo: en baja, este bloque queda al ras del borde de
            la pantalla, y en un teléfono con barra de gestos lo último quedaba debajo de ella. */}
        <div className="px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">{cabecera}</div>
      </div>

      {/* La hoja mide siempre la alta y baja con translateY: abierta, sus últimos (alta − abierta)
          px quedan bajo el borde de la pantalla. Sin este relleno, lo último de la lista no se
          alcanzaba (el botón de «Recalcular ruta», recorrido del 01-12). */}
      <div
        className="min-h-0 flex-1 overflow-y-auto px-4 pt-3"
        style={{ paddingBottom: `calc(2rem + ${ocultoBajoElBorde(alturas, nivel)}px)` }}
        onPointerDown={onPointerDownContenido}
      >
        {children}
      </div>

      {vista ? (
        <div
          className="animate-cascada absolute inset-x-0 bottom-0 flex flex-col overflow-hidden bg-background"
          style={{ top: ALTO_TIRADOR }}
        >
          {vista}
        </div>
      ) : null}
    </div>
    </NivelHojaContexto.Provider>
  );
}
