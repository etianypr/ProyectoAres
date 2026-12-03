"use client";

// La parada activa en la cabecera de la hoja: su tarjeta y los botones del paso que toca (sale
// de pantalla.tsx, spec 002 T037). Es lo único que se mira manejando. Qué botones van sale de
// botones-parada.ts, lo mismo que dibuja la burbuja sobre Google Maps (spec 020): acá solo se les
// pone ícono y clases.
//
// Spec 050 (diseño del dueño, P1, P4, P5, P8, P10, P11): en lo blanco solo la cabecera de la
// parada (número, dirección y «Navegar», sin lápiz); sobre crema, la tarjeta de la foto con las
// fichas (o el carrusel con varios pedidos en el punto) y los botones solo con íconos, todo
// también con la hoja cerrada (dueño, 2026-11-30). Sin el aviso ⚠ dos
// paradas antes: el reparto ya no lleva ⚠ de dirección (se resuelven en Cargar guía).

import { ArrowLeft, ChevronRight, Clock, MapPinOff, PackageCheck, Phone, RotateCw, ScanLine, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import type { Parada } from "../_hooks/use-dia-trabajo";
import type { Fase } from "../_hooks/fase-parada";
import { botonesDeParada, type BotonParada, type ExtraBotones, type IdBoton, type Tono } from "../_hooks/botones-parada";
import type { AvisoAdelante } from "../_hooks/aviso-adelante";
import { CabeceraParada, CarruselParada, FotoYFichas } from "./tarjeta-parada";
import { AccionesHoja } from "./hoja";
import { BOTON_PRINCIPAL, BOTON_RESULTADO, BOTON_SECUNDARIO, CHICO } from "./botones";
import { TituloSeccion } from "./fila-campo";

const BORDE = "border border-separator bg-card";
const CLASE_TONO: Record<Tono, string> = {
  marca: "bg-brand text-brand-foreground",
  ok: "bg-ok text-white",
  peligro: "bg-danger text-white",
  "borde-marca": cn(BORDE, "text-brand"),
  "borde-ok": cn(BORDE, "text-ok"),
  "borde-peligro": cn(BORDE, "text-danger"),
  neutro: cn(BORDE, "text-foreground"),
};

const ICONO: Partial<Record<IdBoton, LucideIcon>> = {
  llamar: Phone,
  escanear: ScanLine,
  entregado: PackageCheck,
  no_se_pudo: X,
  pendiente: RotateCw,
  no_entregado: X,
  otra_hora: Clock,
  todos: PackageCheck,
};

export function ParadaActiva({
  activa,
  fase,
  guardando,
  faltan,
  onNavegar,
  onBoton,
  grupo,
  enFoco,
  onVerPedido,
  extra,
  moverActiva = null,
  onDarPermiso,
}: {
  activa: Parada;
  fase: Fase;
  /** false = sin avisos por WhatsApp. Ya no se muestra nada del receptor (spec 050). */
  whatsapp?: boolean;
  guardando: boolean;
  /** Lo que falta hasta la parada (use-hacia-parada.ts). */
  faltan: { metros: number; segundos: number | null; llegada: number | null } | null;
  /** Navegar con Google Maps y la burbuja (spec 020); sin punto, no hay. */
  onNavegar?: () => void;
  onBoton: (id: IdBoton) => void;
  /** Sale con la 050: el reparto no avisa ⚠ de dirección. */
  adelante?: AvisoAdelante | null;
  onLlamarA?: (parada: Parada) => void;
  /** Las paradas en el mismo punto (spec 033, misma-dir); con el carrusel, `grupo`. */
  juntas?: Parada[];
  /** La activa y las del mismo punto, en orden (use-parada-en-curso.ts). */
  grupo?: Parada[];
  /** La que se ve en el carrusel: a ella van los botones. */
  enFoco?: Parada;
  onVerPedido?: (pedidoId: string) => void;
  extra?: ExtraBotones;
  /** Se guardó otra dirección para ESTA parada (spec 033, cambio-dir-ruta). */
  moverActiva?: { onMover: () => void; onSeguir: () => void } | null;
  /** Falta el permiso de la burbuja: «Sin burbuja · Conceder permiso» (spec 033). */
  onDarPermiso?: () => void;
}) {
  const foco = enFoco ?? activa;
  const pedidos = (grupo ?? [activa]).map((p) => p.pedido);
  // «Volver» va aparte, al final y más liviano: la X lleva a elegir una salida y el conductor
  // necesita a la vista cómo volver a la parada (dueño, 2026-12-02; en la spec 050 había quedado
  // solo la flecha atrás de Android, que sigue sirviendo). De los bloques, vuelve a las salidas.
  const todas = botonesDeParada(foco, fase, extra);
  const esVolver = (f: BotonParada[]) => f.length === 1 && f[0].id === "volver";
  const volver = todas.find(esVolver)?.[0] ?? null;
  const filas = todas.filter((f) => !esVolver(f));

  return (
    // La parada que sigue entra desde la derecha al cerrar la anterior (dueño, 2026-12-01). Con la
    // activa como clave: deslizar el carrusel no la anima.
    <div key={activa.pedido.id} className="animate-entra-parada">
      <CabeceraParada
        secuencia={foco.secuencia}
        pedido={foco.pedido}
        faltan={faltan}
        onNavegar={onNavegar}
      />
      <AccionesHoja>
        {/* La foto, la OF y el pago van también con la hoja cerrada (dueño, 2026-11-30: «la
            viñeta pequeña tiene que tener la foto, la OF, si es por pagar y los botones»). */}
        {pedidos.length > 1 ? (
          <CarruselParada pedidos={pedidos} visibleId={foco.pedido.id} onVer={(id) => onVerPedido?.(id)} />
        ) : (
          <FotoYFichas pedido={foco.pedido} />
        )}
        {moverActiva ? (
          // P11: la parada quedó en otro lugar de la ruta; mientras se decide, sin los botones.
          <div className="flex flex-col gap-3 rounded-tarjeta bg-brand-soft p-3.5 shadow-[inset_0_0_0_1px_var(--sombra-marca)]">
            <p className="flex flex-col gap-0.5">
              <span className="text-base font-bold">Dirección modificada</span>
              <span className="text-[13px] font-medium text-muted">La parada quedó en otro lugar de la ruta.</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={moverActiva.onSeguir} className={cn(BOTON_SECUNDARIO, CHICO)}>
                Mantener orden
              </button>
              <button type="button" onClick={moverActiva.onMover} className={cn(BOTON_PRINCIPAL, CHICO)}>
                Reordenar parada
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Título en frase con su surco, como el formulario (dueño, 2026-12-02: las versalitas
                chicas «se ven muy inteligencia artificial»). */}
            {fase === "salidas" ? <TituloSeccion className="mt-1">Resultado de la parada</TituloSeccion> : null}
            {fase === "horas" ? <TituloSeccion className="mt-1">Solicitó otro horario</TituloSeccion> : null}
            {fase === "horas" ? (
              <BloquesHorarios filas={filas} guardando={guardando} onBoton={onBoton} />
            ) : (
              filas.map((fila, i) => <Fila key={i} fila={fila} guardando={guardando} onBoton={onBoton} />)
            )}
            {volver ? (
              <button type="button" onClick={() => onBoton(volver.id)} className={cn(BOTON_SECUNDARIO, CHICO)}>
                <ArrowLeft className="h-4 w-4" />
                {volver.texto}
              </button>
            ) : null}
          </>
        )}
        {onDarPermiso ? (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <MapPinOff className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 flex-1">Sin burbuja</span>
            <button type="button" onClick={onDarPermiso} className="h-9 shrink-0 rounded-full px-3 text-xs font-semibold text-brand active:bg-card">
              Conceder permiso
            </button>
          </p>
        ) : null}
      </AccionesHoja>
    </div>
  );
}

function Fila({ fila, guardando, onBoton }: { fila: BotonParada[]; guardando: boolean; onBoton: (id: IdBoton) => void }) {
  const [unico] = fila;
  if (fila.length === 1 && SALIDA.has(unico.id)) return <BotonSalida boton={unico} guardando={guardando} onBoton={onBoton} />;
  if (fila.length === 1) {
    const Icono = ICONO[unico.id];
    const clase = unico.tono === "marca" ? BOTON_PRINCIPAL : cn(BOTON_RESULTADO, CLASE_TONO[unico.tono], "w-full");
    return (
      <button disabled={unico.escribe && guardando} onClick={() => onBoton(unico.id)} className={clase}>
        {Icono ? <Icono className="h-4 w-4" /> : null}
        {unico.texto}
      </button>
    );
  }
  // La fila de la parada (spec 050, diseño del dueño): solo íconos, de 56 px. Verde = pedido
  // entregado, rojo = no se entrega y el redondo del medio, siempre centrado, llama (naranja claro,
  // dueño 2026-11-30) o escanea (gris). El nombre de cada uno va en `aria-label`.
  if (fila.some((x) => x.soloIcono)) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5">
        {fila.map((boton) => {
          const Icono = ICONO[boton.id];
          if (boton.soloIcono) {
            return (
              <button
                key={boton.id}
                onClick={() => onBoton(boton.id)}
                aria-label={boton.texto}
                className={cn(
                  "flex h-14 w-14 items-center justify-center rounded-full transition-transform active:scale-[0.97]",
                  boton.id === "llamar" ? "border-2 border-brand bg-brand-soft text-brand" : "border-2 border-separator bg-card text-muted",
                )}
              >
                {Icono ? <Icono className="h-7 w-7" strokeWidth={boton.id === "llamar" ? 1.8 : 2} /> : null}
              </button>
            );
          }
          const IconoGrande = Icono ?? X;
          return (
            <button
              key={boton.id}
              disabled={boton.escribe && guardando}
              onClick={() => onBoton(boton.id)}
              aria-label={boton.texto}
              className={cn(
                "flex h-14 w-full items-center justify-center rounded-full transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
                boton.tono === "ok"
                  ? "bg-ok text-white shadow-[0_6px_16px_var(--sombra-ok)]"
                  : boton.tono === "peligro"
                    ? "bg-danger text-white shadow-[0_6px_16px_var(--sombra-peligro)]"
                    : CLASE_TONO[boton.tono],
              )}
            >
              <IconoGrande className="h-[30px] w-[30px]" strokeWidth={boton.id === "entregado" ? 2.2 : 2.4} />
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className={cn("grid items-center gap-2", fila.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {fila.map((boton) => {
        const Icono = ICONO[boton.id];
        return (
          <button
            key={boton.id}
            disabled={boton.escribe && guardando}
            onClick={() => onBoton(boton.id)}
            className={cn(BOTON_RESULTADO, CLASE_TONO[boton.tono])}
          >
            {Icono ? <Icono className="h-4 w-4 shrink-0" /> : null}
            {boton.texto}
          </button>
        );
      })}
    </div>
  );
}

/** Los bloques horarios (P5): grilla de 2, de 48, en mono. */
function BloquesHorarios({ filas, guardando, onBoton }: { filas: BotonParada[][]; guardando: boolean; onBoton: (id: IdBoton) => void }) {
  const bloques = filas.flat();
  return (
    <div className="grid grid-cols-2 gap-2">
      {bloques.map((b, i) => (
        <button
          key={b.id}
          disabled={guardando}
          onClick={() => onBoton(b.id)}
          className={cn(
            BOTON_SECUNDARIO,
            "font-mono text-[15px] tabular-nums",
            i === bloques.length - 1 && bloques.length % 2 === 1 && "col-span-2",
          )}
        >
          {b.texto}
        </button>
      ))}
    </div>
  );
}

const SALIDA = new Set<IdBoton>(["pendiente", "otra_hora", "no_entregado"]);

/** Una salida de la parada (P4): tarjeta de 56 con su ícono en cuadrado y un chevron. Solo el nombre:
 *  la consecuencia escrita debajo salió (dueño, 2026-12-02: «está bien con decir dejar como
 *  pendiente y descartar por hoy»). «Descartar por hoy» va en rojo. */
function BotonSalida({ boton, guardando, onBoton }: { boton: BotonParada; guardando: boolean; onBoton: (id: IdBoton) => void }) {
  const descartar = boton.id === "no_entregado";
  const Icono = boton.id === "pendiente" ? RotateCw : boton.id === "otra_hora" ? Clock : X;
  return (
    <button
      disabled={guardando}
      onClick={() => onBoton(boton.id)}
      className={cn(
        "flex min-h-14 w-full items-center gap-3 rounded-campo px-3 py-2 text-left transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        descartar ? "bg-danger-bg shadow-[inset_0_0_0_1px_var(--sombra-peligro)]" : "bg-card shadow-[0_0_0_1px_var(--separator)]",
      )}
    >
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          boton.id === "pendiente" ? "bg-warn-bg text-warn" : boton.id === "otra_hora" ? "bg-brand-soft text-brand" : "bg-danger text-white",
        )}
      >
        <Icono className="h-5 w-5" />
      </span>
      <span className={cn("min-w-0 flex-1 text-[15px] font-semibold", descartar && "text-danger")}>{boton.texto}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
    </button>
  );
}
