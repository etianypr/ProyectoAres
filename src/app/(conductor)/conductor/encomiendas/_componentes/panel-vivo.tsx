"use client";

// Lo que va bajo la cámara del escáner en vivo (spec 028), al detalle del diseño del dueño
// (spec 050): la etiqueta leyéndose, en blanco (C2); ya leída, la cabecera blanca y las
// tarjetas sobre crema (C3); la que no está en el día (C4); la de otra parada, abierto desde
// la parada (C11); y el teléfono escrito a mano (C10). Salió de escaner-vivo.tsx (A7): la
// lógica sigue en use-escaner-vivo.ts y estas piezas solo dibujan.

import type { ReactNode } from "react";
import { AlertTriangle, Check, Package, Phone, User } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatoOf, textoReferencia } from "@/lib/encomiendas/paquete";
import { sePuedeQuitarBulto, type ResultadoEscaneo } from "@/lib/encomiendas/local/almacen";
import type { EstadoVivo } from "../_hooks/estado-escaner-vivo";
import { textoOtraParada, type PaqueteEsperado } from "../_hooks/otra-parada";
import { AvisoOtraParada } from "./aviso-otra-parada";
import { BOTON_PRINCIPAL, PILDORA } from "./botones";
import { Dato, DatoPago, DatosLeyendo, telefonoLegible } from "./datos-etiqueta";
import { FICHA_AVISO, FICHA_GRIS, FICHA_OK } from "./fichas";
import { ENTRADA_FILA } from "./fila-campo";
import { NumParada } from "./num-parada";
import { HOJA_CABECERA, LISTA, TARJETA, TEXTO_2 } from "./superficies";

type Etiqueta = Extract<EstadoVivo, { tipo: "etiqueta" }>;
type NoEsta = Extract<EstadoVivo, { tipo: "noEsta" }>;

/** La parte blanca de arriba cuando el panel va sobre crema (C3, C4, C10). */
const CABECERA_PANEL = cn("-mx-4 px-4 pb-3.5 pt-4", HOJA_CABECERA);

/** El número de la parada en su cuadrado de 60 (C2, C3, C10). */
function Cuadro({ children }: { children: ReactNode }) {
  return <NumParada className="h-[60px] w-[60px] rounded-[18px] text-[28px]">{children}</NumParada>;
}

/** «PARADA · de 24» al lado del cuadrado; sin ruta, «SIN RUTA ASIGNADA» (spec 005). */
function Parada({ parada }: { parada: ResultadoEscaneo["parada"] }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Cuadro>{parada ? parada.n : <Package className="h-6 w-6" />}</Cuadro>
      {parada ? (
        <span className="flex flex-col">
          <span className="text-xs font-semibold tracking-[0.06em] text-brand">PARADA</span>
          <span className="text-lg font-semibold text-muted">de {parada.total}</span>
        </span>
      ) : (
        <span className="text-base font-bold">SIN RUTA ASIGNADA</span>
      )}
    </div>
  );
}

/** «✓ Leída»; sin ningún dato firme no lo es (spec 033). `cerrada`: leída, o sin cámara (no se leerá). */
function FichaLeida({ e, cerrada = e.leida }: { e: Etiqueta; cerrada?: boolean }) {
  if (!cerrada) return null;
  if (!e.conDato) return <span className={FICHA_GRIS}>{e.escrita ? "OF ingresada" : "Solo el código"}</span>;
  return (
    <span className={FICHA_OK}>
      <Check className="h-3.5 w-3.5" />
      Leída
    </span>
  );
}

function LineaOf({ e, className }: { e: Etiqueta; className?: string }) {
  return (
    <p className={cn("font-mono text-[13px] tabular-nums text-muted", className)}>
      OF {formatoOf(e.r.pedido.of ?? "")}
      {/* Spec 039: la nómina la dejó con un «0» donde el código dice «8». */}
      {e.r.ofAntes ? ` · corregida (era ${formatoOf(e.r.ofAntes)})` : ""}
      {/* Sin contar cuadros: un texto que cambia en cada cuadro redibujaba la pantalla, y con
          la cámara encendida cada redibujo puede trabar 1 a 5 s (spec 028). */}
      {!e.leida && e.votos ? " · leyendo…" : ""}
    </p>
  );
}

/** La etiqueta de un pedido del día: leyéndose (C2), leída (C3) o de otra parada (C11). */
export function EtiquetaViva({
  e,
  esperado,
  avisoDireccion,
  botonCorregir,
  onQuitarUno,
  sinCamara = false,
}: {
  e: Etiqueta;
  esperado: PaqueteEsperado | null;
  avisoDireccion: string | null;
  botonCorregir: (actual: string | null, pedidoId: string) => ReactNode;
  onQuitarUno: () => void;
  /** La cámara no abrió: la OF se escribió y no se va a leer nada más. */
  sinCamara?: boolean;
}) {
  const p = e.r.pedido;
  const aviso = avisoDireccion ? <p className="rounded-xl bg-surface px-3 py-2 text-sm">{avisoDireccion}</p> : null;

  // C11: abierto desde la parada, el paquete es de otra. La lectura sigue: se pasa el que va.
  if (textoOtraParada(esperado, e.r)) {
    const descripcion = textoReferencia(p.referencia);
    return (
      <>
        <div className="flex items-start justify-between gap-2">
          {e.r.parada ? (
            <p className="tabular-nums">
              <span className="text-sm font-medium text-muted">PARADA </span>
              <b className="text-5xl font-bold leading-none text-brand">{e.r.parada.n}</b>
              <span className="text-xl font-medium text-muted"> de {e.r.parada.total}</span>
            </p>
          ) : (
            <p className="text-lg font-bold">SIN RUTA ASIGNADA</p>
          )}
          <span className={FICHA_AVISO}>
            <AlertTriangle className="h-3.5 w-3.5" />
            Otra parada
          </span>
        </div>
        <LineaOf e={e} />
        <AvisoOtraParada esperado={esperado} r={e.r} />
        {descripcion ? <p className="text-sm font-semibold text-brand">{descripcion}</p> : null}
      </>
    );
  }

  const bultos =
    (p.bultos != null && p.bultos > 1) || sePuedeQuitarBulto(e.r) ? (
      <div className={cn(TARJETA, "flex items-center justify-between gap-2 py-3")}>
        <span className="flex items-center gap-2.5 text-[15px] font-semibold">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
            <Package className="h-4 w-4" />
          </span>
          Bultos {p.bultosEscaneados.length} de {p.bultos ?? 1}
        </span>
        {/* El bulto escrito de más o escaneado de más (spec 033): solo el último. */}
        {sePuedeQuitarBulto(e.r) ? (
          <button type="button" onClick={onQuitarUno} className={cn(PILDORA, "h-10 text-foreground")}>
            −1 bulto
          </button>
        ) : null}
      </div>
    ) : null;

  // C2: mientras se lee, en blanco, con lo que van diciendo los cuadros. Sin cámara no se lee
  // nada: se ve como C3, con lo guardado («Leyendo…» quedaba para siempre).
  if (!e.leida && !sinCamara) {
    return (
      <>
        <Parada parada={e.r.parada} />
        <LineaOf e={e} />
        {bultos}
        {aviso}
        <div className="flex flex-col gap-1.5">
          <DatosLeyendo
            votos={e.votos}
            telefono={e.telefonoAMano ? p.telefono || null : null}
            accionTelefono={botonCorregir(e.telefonoAMano ? p.telefono || null : (e.votos?.lectura.telefono ?? (p.telefono || null)), p.id)}
          />
        </div>
      </>
    );
  }

  // C3: leída, lo que quedó guardado (solo lo firme).
  return (
    <>
      <div className={CABECERA_PANEL}>
        <div className="flex items-center justify-between gap-2">
          <Parada parada={e.r.parada} />
          <FichaLeida e={e} cerrada={e.leida || sinCamara} />
        </div>
        <LineaOf e={e} className="mt-2" />
      </div>
      {bultos}
      {aviso}
      <div className={cn(TARJETA, "flex flex-col gap-1.5 py-3")}>
        <Dato valor={p.nombre || null} firme vacio="Destinatario sin leer" />
        <Dato valor={telefonoLegible(p.telefono || null)} firme mono vacio="Teléfono sin leer" accion={botonCorregir(p.telefono || null, p.id)} />
        <DatoPago
          porPagar={p.porPagar}
          monto={p.montoPorPagar}
          firme={p.porPagar !== true || p.montoPorPagar != null}
          vacio="Pago sin leer"
        />
      </div>
    </>
  );
}

/** C4: la OF no está en el día. No es ⚠ (spec 049): se sigue leyendo y todo va al pedido nuevo. */
export function NoEstaViva({ e, sinCamara = false, children }: { e: NoEsta; sinCamara?: boolean; children: ReactNode }) {
  return (
    <>
      <div className={CABECERA_PANEL}>
        <div className="flex items-center gap-3">
          <NumParada className="bg-warn-bg text-warn shadow-[0_4px_12px_var(--sombra-aviso)]">
            <AlertTriangle className="h-5 w-5" />
          </NumParada>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold leading-tight">No está en los pedidos de hoy</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-muted">OF {formatoOf(e.of)}</p>
          </div>
          {e.leida ? (
            <span className={FICHA_OK}>
              <Check className="h-3.5 w-3.5" />
              Leída
            </span>
          ) : null}
        </div>
      </div>
      {/* Sin cámara no hay etiqueta que leer: el pedido nuevo se completa en el formulario. */}
      {sinCamara ? null : (
        <div className={cn(TARJETA, "py-1")}>
          <DatosLeyendo votos={e.votos} conIconos />
        </div>
      )}
      {children}
    </>
  );
}

/** C10: el teléfono escrito a mano con ✎, con el +56 9 fijo como en Nuevo pedido (M11). */
export function TelefonoVivo({
  e,
  valor,
  error,
  campo,
  onCambiar,
  onGuardar,
}: {
  /** La etiqueta de la tarjeta en que se tocó ✎ (null si ya no está a la vista). */
  e: Etiqueta | null;
  valor: string;
  error: string | null;
  campo: React.RefObject<HTMLInputElement | null>;
  onCambiar: (v: string) => void;
  onGuardar: () => void;
}) {
  return (
    <>
      {e ? (
        <div className={CABECERA_PANEL}>
          <div className="flex items-center gap-3">
            <Cuadro>{e.r.parada ? e.r.parada.n : <Package className="h-6 w-6" />}</Cuadro>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-[0.08em] text-muted">
                {e.r.parada ? `PARADA · DE ${e.r.parada.total}` : "SIN RUTA ASIGNADA"}
              </p>
              <p className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums">OF {formatoOf(e.r.pedido.of ?? "")}</p>
            </div>
            <FichaLeida e={e} />
          </div>
        </div>
      ) : (
        <div className="h-2" />
      )}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className={LISTA}>
        {e?.r.pedido.nombre ? (
          <div className="flex items-center gap-3 border-b border-divider px-3.5 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
              <User className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className={TEXTO_2}>Destinatario</p>
              <p className="truncate text-[15px] font-semibold">{e.r.pedido.nombre}</p>
            </div>
            <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Leído" />
          </div>
        ) : null}
        <label className="flex items-center gap-3 bg-card px-3.5 py-3 shadow-[inset_3px_0_0_var(--brand)]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand text-brand-foreground">
            <Phone className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-brand">Teléfono</span>
            <span className="flex items-baseline gap-1.5">
              {!valor.trim().startsWith("+") ? <span className="shrink-0 font-mono text-base text-muted">+56 9</span> : null}
              <input
                ref={campo}
                type="tel"
                inputMode="tel"
                autoComplete="off"
                value={valor}
                onChange={(ev) => onCambiar(ev.target.value)}
                enterKeyHint="done"
                onKeyDown={(ev) => {
                  if (ev.key === "Enter") onGuardar();
                }}
                className={cn(ENTRADA_FILA, "font-mono text-lg font-semibold tabular-nums")}
              />
            </span>
          </span>
        </label>
      </div>
      <button type="button" disabled={!valor.trim()} onClick={onGuardar} className={BOTON_PRINCIPAL}>
        <Check className="h-5 w-5" />
        Guardar teléfono
      </button>
    </>
  );
}
