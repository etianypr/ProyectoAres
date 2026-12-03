"use client";

// La parada activa (spec 003), como el diseño del dueño (spec 050, P1, P7, P8):
//   · `CabeceraParada`, en lo blanco de la hoja: el número en su cuadrado, la dirección (adonde
//     se va) y «Navegar» con los km y la hora de llegada; sin lápiz (dueño, 2026-12-01: «no debería
//     aparecer en la parada actual», como P1): se edita desde la ruta del día. Debajo,
//     en gris chico, lo útil para entregar (dueño, 2026-11-30: «dejar las útiles»): el nombre,
//     la referencia, los bultos y las notas.
//   · `FotoYFichas`, sobre crema: la foto del paquete (para sacarlo del vehículo sin leer
//     etiquetas) y las fichas de la OF y del pago (spec 046).
//   · `CarruselParada`: con varios pedidos en el mismo punto, una tarjeta por pedido que se
//     desliza (también arrastrando con el mouse), con «1 de 2» y sin puntos: la siguiente asoma;
//     los botones van al que se ve (use-parada-en-curso.ts).

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Navigation } from "lucide-react";
import { formatDistancia, formatDuracion, formatTime } from "@/lib/comun/format";
import { cn } from "@/lib/comun/utils";
import { textoReferencia } from "@/lib/encomiendas/paquete";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import { useFotoGuardada } from "../_hooks/use-foto-paquete";
import { pagoDelPedido } from "../_hooks/por-pagar";
import { FichaOf, FichaPago, FotoPaquete } from "./fichas-parada";
import { NumParada } from "./num-parada";
import { TARJETA } from "./superficies";

type Faltan = { metros: number; segundos: number | null; llegada: number | null } | null;

/** Lo útil para entregar, en un renglón gris (nombre, referencia, bultos, notas). */
function detallesDelPedido(pedido: Pedido): string[] {
  const bultos =
    pedido.bultos != null && pedido.bultos > 1
      ? `${pedido.bultos} bultos${pedido.bultosEscaneados.length < pedido.bultos ? ` · escaneados ${pedido.bultosEscaneados.length}` : ""}`
      : null;
  return [pedido.nombre, textoReferencia(pedido.referencia), bultos, pedido.notas].filter((x): x is string => Boolean(x && x.trim()));
}

export function CabeceraParada({
  secuencia,
  pedido,
  faltan,
  onNavegar,
}: {
  secuencia: number;
  pedido: Pedido;
  /** Lo que falta hasta la parada (spec 017, N4; use-hacia-parada.ts). */
  faltan: Faltan;
  /** Navegar con Google Maps y la burbuja de ARES (spec 020). Sin punto, no hay. */
  onNavegar?: () => void;
}) {
  const detalles = detallesDelPedido(pedido);
  const conDistancia = faltan != null && faltan.metros > 0;
  return (
    <div className="pt-1">
      <div className="flex items-center gap-3">
        <NumParada>{secuencia}</NumParada>
        {/* Lo principal es la dirección: siempre hay una y es adonde se va (dueño, 2026-11-16). */}
        <p className="line-clamp-2 min-w-0 flex-1 text-xl font-extrabold leading-[1.15]">{pedido.direccion || "Sin dirección"}</p>
        {conDistancia || onNavegar ? (
          <div className="flex shrink-0 flex-col items-end gap-1">
            <button
              type="button"
              disabled={!onNavegar}
              onClick={onNavegar}
              aria-label="Navegar con Google Maps"
              className="flex h-9 items-center gap-1 rounded-full bg-brand-soft px-3.5 text-sm font-semibold text-brand active:scale-[0.97] disabled:active:scale-100"
            >
              {onNavegar ? <Navigation className="h-4 w-4 shrink-0" /> : null}
              {conDistancia ? <span className="font-mono tabular-nums">{formatDistancia(faltan.metros)}</span> : "Navegar"}
            </button>
            {faltan?.segundos != null && faltan.segundos > 0 ? (
              <span className="font-mono text-xs tabular-nums text-muted">
                {formatDuracion(faltan.segundos)}
                {faltan.llegada != null ? ` · ${formatTime(new Date(faltan.llegada))}` : ""}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {detalles.length > 0 ? <p className="mt-1.5 line-clamp-2 text-xs text-muted">{detalles.join(" · ")}</p> : null}
    </div>
  );
}

/** La tarjeta blanca de la parada: la foto del paquete y las fichas de la OF y del pago. */
/** `enLista`: abierta en la ruta del día (P3/P12), sin tarjeta propia y la foto con borde. */
export function FotoYFichas({ pedido, contador, enLista = false, className }: { pedido: Pedido; contador?: string; enLista?: boolean; className?: string }) {
  const urlFoto = useFotoGuardada(pedido.fotoId);
  const [ampliada, setAmpliada] = useState(false);
  return (
    <div className={cn(enLista ? "flex gap-2" : cn(TARJETA, "flex gap-2 p-2"), className)}>
      <div className="relative flex min-w-0 flex-1">
        <FotoPaquete url={urlFoto} onAmpliar={() => setAmpliada(true)} conBorde={enLista} />
        {contador ? (
          <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-muted">{contador}</span>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col gap-1">
        <FichaOf of={pedido.of} />
        <FichaPago pago={pagoDelPedido(pedido)} />
      </div>
      {ampliada && urlFoto && typeof document !== "undefined"
        ? createPortal(
            <button
              type="button"
              onClick={() => setAmpliada(false)}
              aria-label="Cerrar foto"
              className="animate-fade-in fixed inset-0 z-pantalla flex items-center justify-center bg-black/90 p-4"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- URL local del teléfono */}
              <img src={urlFoto} alt="Foto del paquete" className="max-h-full max-w-full rounded-xl object-contain" />
            </button>,
            document.body,
          )
        : null}
    </div>
  );
}

/** El hueco entre tarjetas del carrusel (gap-2.5): una tarjeta y su hueco son un paso. */
const HUECO_CARRUSEL = 10;
/** Lo que hay que arrastrar con el mouse para pasar a la otra tarjeta. */
const ARRASTRE_CARRUSEL = 40;

/** Varios pedidos en el mismo punto (P8): se deslizan de lado y la siguiente asoma a la derecha,
 *  así que no lleva puntos (dueño, 2026-12-01: «se ve cuál es la siguiente»). Avisa cuál quedó a
 *  la vista para que los botones vayan a ese. */
export function CarruselParada({ pedidos, visibleId, onVer }: { pedidos: Pedido[]; visibleId: string; onVer: (id: string) => void }) {
  const tira = useRef<HTMLDivElement>(null);
  const indice = Math.max(0, pedidos.findIndex((p) => p.id === visibleId));
  // Con el mouse (el PC de pruebas) no hay deslizar nativo: se arrastra a mano, sin el imán del
  // scroll-snap mientras tanto (si no, devuelve la tira a cada movimiento). En el teléfono
  // desliza el navegador.
  const arrastre = useRef<{ x: number; inicio: number; movio: boolean } | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const soltadoEn = useRef(0);

  const paso = () => ((tira.current?.children[0] as HTMLElement | undefined)?.offsetWidth ?? 300) + HUECO_CARRUSEL;
  const aLaVista = () => {
    const el = tira.current;
    // Al tope del desplazamiento se ve el último, aunque el redondeo diga el anterior (pantalla
    // ancha: el último no alcanza a llegar al borde izquierdo).
    if (el && el.scrollWidth > el.clientWidth + 2 && el.scrollLeft >= el.scrollWidth - el.clientWidth - 2) return pedidos.length - 1;
    return Math.min(pedidos.length - 1, Math.max(0, Math.round((el?.scrollLeft ?? 0) / paso())));
  };

  // Si el que se veía salió (se marcó), la tira vuelve a mostrar el que quedó a la vista. Solo
  // si no es ya el que se ve: mientras se desliza, el que se ve cambia a mitad de camino y
  // moverla ahí cortaba el gesto.
  useEffect(() => {
    if (arrastre.current?.movio) return;
    const el = tira.current;
    if (!el || Math.round(el.scrollLeft / paso()) === indice) return;
    el.scrollTo({ left: indice * paso(), behavior: "smooth" });
  }, [indice, pedidos.length]);

  function alDeslizar() {
    const p = pedidos[aLaVista()];
    if (p && p.id !== visibleId) onVer(p.id);
  }

  function alBajar(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    arrastre.current = { x: e.clientX, inicio: e.currentTarget.scrollLeft, movio: false };
  }
  function alMover(e: React.PointerEvent<HTMLDivElement>) {
    const a = arrastre.current;
    if (!a) return;
    const dx = e.clientX - a.x;
    if (!a.movio) {
      if (Math.abs(dx) < 6) return;
      a.movio = true;
      setArrastrando(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    e.currentTarget.scrollLeft = a.inicio - dx;
  }
  function alSoltar(e: React.PointerEvent<HTMLDivElement>) {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a?.movio) return;
    soltadoEn.current = Date.now();
    setArrastrando(false);
    // Más de 40 px hacia un lado pasa a la tarjeta de al lado, como la hoja (alturas-hoja.ts).
    const dx = e.clientX - a.x;
    const desde = Math.round(a.inicio / paso());
    const destino = Math.min(pedidos.length - 1, Math.max(0, desde + (dx < -ARRASTRE_CARRUSEL ? 1 : dx > ARRASTRE_CARRUSEL ? -1 : 0)));
    e.currentTarget.scrollTo({ left: destino * paso(), behavior: "smooth" });
  }

  return (
    <div
      ref={tira}
      onScroll={alDeslizar}
      onPointerDown={alBajar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
      // El clic que llega al soltar un arrastre no abre la foto.
      onClickCapture={(e) => {
        if (Date.now() - soltadoEn.current < 300) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      aria-label="Pedidos en esta parada, desliza para ver el siguiente"
      className={cn(
        "-mx-4 flex gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-1 pt-0.5 [scrollbar-width:none]",
        arrastrando ? "cursor-grabbing select-none" : "snap-x snap-mandatory cursor-grab",
      )}
    >
      {pedidos.map((p, i) => (
        <FotoYFichas key={p.id} pedido={p} contador={`${i + 1} de ${pedidos.length}`} className="w-[300px] shrink-0 snap-start" />
      ))}
    </div>
  );
}
