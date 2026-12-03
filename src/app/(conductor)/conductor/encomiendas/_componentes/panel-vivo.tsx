"use client";

// Lo que va bajo la cámara del escáner en vivo (spec 028), al detalle del diseño del dueño
// (spec 050): la etiqueta de un pedido del día, leyéndose o leída, en una sola lista; la que no
// está en el día (C4); y la de otra parada, abierto desde la parada (C11). Salió de
// escaner-vivo.tsx (A7): la lógica sigue en use-escaner-vivo.ts y estas piezas solo dibujan.
//
// La lista es la de corregir el teléfono (C10), ahora la tarjeta principal (dueño, 2026-12-03:
// «la pantalla de edición que ahora sea la principal del escáner, no se carga otra página aparte
// y ganamos en diseño»): ✎ en la fila del nombre o del teléfono lo edita ahí mismo.

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { AlertTriangle, Banknote, Check, Package, Pencil, Phone, User, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatoOf, textoReferencia } from "@/lib/encomiendas/paquete";
import { sePuedeQuitarBulto } from "@/lib/encomiendas/local/almacen";
import type { DatoAMano, EstadoVivo } from "../_hooks/estado-escaner-vivo";
import { textoOtraParada, type PaqueteEsperado } from "../_hooks/otra-parada";
import { AvisoOtraParada } from "./aviso-otra-parada";
import { BOTON_ICONO, PILDORA, PULSAR } from "./botones";
import { DatosLeyendo, FichaCobro, MarcaDato, pagoTexto, telefonoLegible } from "./datos-etiqueta";
import { FICHA_AVISO, FICHA_GRIS, FICHA_OK } from "./fichas";
import { ENTRADA_FILA } from "./fila-campo";
import { NumParada } from "./num-parada";
import { FILA_DESTACADA, HOJA_CABECERA, LISTA, TARJETA, TEXTO_2 } from "./superficies";

type Etiqueta = Extract<EstadoVivo, { tipo: "etiqueta" }>;
type NoEsta = Extract<EstadoVivo, { tipo: "noEsta" }>;

/** ✎ abierto en esta tarjeta: el dato, lo que se va escribiendo y cómo se guarda. El campo (su
 *  ref) va aparte: dentro del objeto, React lo toma todo por un ref y no deja leerlo al dibujar. */
export type EdicionViva = {
  dato: DatoAMano;
  valor: string;
  error: string | null;
  onCambiar: (v: string) => void;
  onGuardar: () => void;
};

/** La parte blanca de arriba cuando el panel va sobre crema (C3, C4, C10). */
const CABECERA_PANEL = cn("-mx-4 px-4 pb-3.5 pt-4", HOJA_CABECERA);

/** Una fila de la lista: 60 px como mínimo, con la línea abajo salvo la última. */
const FILA_LISTA = "flex min-h-[60px] items-center gap-3 border-b border-divider px-3.5 py-2.5 last:border-b-0";

/** El número de la parada en su cuadrado de 60. */
function Cuadro({ children }: { children: ReactNode }) {
  return <NumParada className="h-[60px] w-[60px] rounded-[18px] text-[28px]">{children}</NumParada>;
}

/** El ícono de la fila: suave, o lleno en la que se está escribiendo. */
function IconoFila({ icono: Icono, activo = false }: { icono: LucideIcon; activo?: boolean }) {
  return (
    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]", activo ? "bg-brand text-brand-foreground" : "bg-brand-soft text-brand")}>
      <Icono className="h-4 w-4" />
    </span>
  );
}

/** «✓ Leída»; sin ningún dato firme no lo es (spec 033). `cerrada`: leída, o sin cámara (no se leerá). */
function FichaLeida({ e, cerrada }: { e: Etiqueta; cerrada: boolean }) {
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

/** Un dato de la etiqueta en su fila: qué es, el valor (o lo que falta) y su ✓ o «revisar». */
function FilaDato({
  icono,
  etiqueta,
  valor,
  vacio,
  firme,
  mono = false,
  apagado = false,
  accion,
  children,
}: {
  icono: LucideIcon;
  etiqueta: string;
  valor: string | null;
  vacio: string;
  firme: boolean;
  mono?: boolean;
  /** Un dato que no pide nada («No se cobra»): en gris. */
  apagado?: boolean;
  accion?: ReactNode;
  /** El valor dibujado de otra forma (la ficha del POR PAGAR). */
  children?: ReactNode;
}) {
  return (
    <div className={FILA_LISTA}>
      <IconoFila icono={icono} />
      <div className="min-w-0 flex-1">
        <p className={TEXTO_2}>{etiqueta}</p>
        {children ?? (
          <p className={cn("truncate text-[15px]", valor && !apagado ? "font-semibold" : "font-medium text-muted", valor && mono && "font-mono tabular-nums")}>
            {valor ?? vacio}
          </p>
        )}
      </div>
      {/* La ficha del POR PAGAR va sin ✓: sin el monto firme ya dice «monto por revisar». */}
      {children ? null : <MarcaDato valor={valor} firme={firme} />}
      {accion}
    </div>
  );
}

/** El nombre o el teléfono escribiéndose en su misma fila (C10), con el +56 9 fijo como en Nuevo
 *  pedido (M11), y el ✓ que guarda donde estaba el ✎: la tarjeta no cambia (dueño, 2026-12-03: «la
 *  edición debería hacerse en la misma»). La cámara está apagada mientras tanto (use-camara-viva.ts). */
function FilaEscribiendo({ edicion, campo }: { edicion: EdicionViva; campo: RefObject<HTMLInputElement | null> }) {
  const telefono = edicion.dato === "telefono";
  // El ✓ queda donde estaba el ✎: un segundo toque al ✎ (con la cámara, un redibujo tarda 1 a 5 s)
  // caía en el ✓ y guardaba lo leído sin revisar como escrito a mano. Un toque hecho antes de que
  // el ✓ estuviera a la vista no guarda (revisión 2026-12-03).
  const visibleDesde = useRef(Infinity);
  useEffect(() => {
    visibleDesde.current = performance.now();
  }, []);
  return (
    <div className={cn(FILA_LISTA, FILA_DESTACADA, "pr-2.5")}>
      <label className="flex min-w-0 flex-1 items-center gap-3">
        <IconoFila icono={telefono ? Phone : User} activo />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-brand">{telefono ? "Teléfono" : "Destinatario"}</span>
          <span className="flex items-baseline gap-1.5">
            {telefono && !edicion.valor.trim().startsWith("+") ? <span className="shrink-0 font-mono text-base text-muted">+56 9</span> : null}
            <input
              ref={campo}
              type={telefono ? "tel" : "text"}
              inputMode={telefono ? "tel" : "text"}
              autoComplete="off"
              autoCapitalize={telefono ? undefined : "words"}
              // Un apellido no es una palabra del diccionario: el teclado no lo cambia.
              autoCorrect="off"
              spellCheck={false}
              value={edicion.valor}
              onChange={(ev) => edicion.onCambiar(ev.target.value)}
              enterKeyHint="done"
              onKeyDown={(ev) => {
                if (ev.key === "Enter") edicion.onGuardar();
              }}
              className={cn(ENTRADA_FILA, "text-lg font-semibold", telefono && "font-mono tabular-nums")}
            />
          </span>
        </span>
      </label>
      <button
        type="button"
        disabled={!edicion.valor.trim()}
        onClick={(ev) => {
          if (ev.timeStamp >= visibleDesde.current) edicion.onGuardar();
        }}
        aria-label={telefono ? "Guardar teléfono" : "Guardar nombre"}
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-[0_4px_12px_var(--sombra-marca)] disabled:opacity-40",
          PULSAR,
        )}
      >
        <Check className="h-5 w-5" />
      </button>
    </div>
  );
}

/** La etiqueta de un pedido del día: la lista, leyéndose o leída, o la de otra parada (C11). */
export function EtiquetaViva({
  e,
  esperado,
  avisoDireccion,
  edicion,
  campo,
  onCorregir,
  onQuitarUno,
  sinCamara = false,
}: {
  e: Etiqueta;
  esperado: PaqueteEsperado | null;
  avisoDireccion: string | null;
  /** ✎ abierto en esta etiqueta (null: sin editar). */
  edicion: EdicionViva | null;
  /** El campo del dato que se edita: el teclado sube recién con la cámara apagada (escaner-vivo.tsx). */
  campo: RefObject<HTMLInputElement | null>;
  /** ✎ del nombre o del teléfono, con el valor del que se parte. */
  onCorregir: (dato: DatoAMano, actual: string | null) => void;
  onQuitarUno: () => void;
  /** La cámara no abrió: la OF se escribió y no se va a leer nada más. */
  sinCamara?: boolean;
}) {
  const p = e.r.pedido;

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

  // Mientras se lee se ve lo que van diciendo los cuadros (solo lo firme lleva ✓); leída, o sin
  // cámara (no se va a leer nada), lo guardado. Lo corregido con ✎ manda sobre lo que se lee.
  const cerrada = e.leida || sinCamara;
  const l = cerrada ? null : e.votos?.lectura;
  const firme = (d: string) => cerrada || Boolean(l && !l.dudosos.includes(d));
  const nombre = cerrada || e.nombreAMano ? p.nombre || null : (l?.destinatario ?? null);
  const telefono = cerrada || e.telefonoAMano ? p.telefono || null : (l?.telefono ?? null);
  const porPagar = cerrada ? p.porPagar : (l?.porPagar ?? null);
  const monto = cerrada ? p.montoPorPagar : (l?.montoPorPagar ?? null);
  // El ✎ parte de lo que se ve; leyendo y sin nada leído, de lo que ya tenía el pedido.
  const lapiz = (dato: DatoAMano, actual: string | null) =>
    edicion ? null : (
      <button
        type="button"
        onClick={() => onCorregir(dato, actual)}
        aria-label={dato === "telefono" ? "Corregir teléfono" : "Corregir nombre"}
        className={cn("-mr-2 h-10 w-10", BOTON_ICONO)}
      >
        <Pencil className="h-4 w-4 text-brand" />
      </button>
    );

  return (
    <>
      <div className={CABECERA_PANEL}>
        <div className="flex items-center gap-3">
          <Cuadro>{e.r.parada ? e.r.parada.n : <Package className="h-6 w-6" />}</Cuadro>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold tracking-[0.08em] text-muted">
              {e.r.parada ? `PARADA · DE ${e.r.parada.total}` : "SIN RUTA ASIGNADA"}
            </p>
            <LineaOf e={e} className="mt-0.5 text-[15px] font-semibold text-foreground" />
          </div>
          <FichaLeida e={e} cerrada={cerrada} />
        </div>
      </div>
      {edicion?.error ? <p className="text-sm text-danger">{edicion.error}</p> : null}
      {avisoDireccion ? <p className="rounded-xl bg-surface px-3 py-2 text-sm">{avisoDireccion}</p> : null}
      <div className={LISTA}>
        {edicion?.dato === "nombre" ? (
          <FilaEscribiendo edicion={edicion} campo={campo} />
        ) : (
          <FilaDato
            icono={User}
            etiqueta="Destinatario"
            valor={nombre}
            vacio={cerrada ? "Sin leer" : "Leyendo destinatario…"}
            firme={e.nombreAMano || firme("destinatario")}
            accion={lapiz("nombre", nombre ?? (p.nombre || null))}
          />
        )}
        {edicion?.dato === "telefono" ? (
          <FilaEscribiendo edicion={edicion} campo={campo} />
        ) : (
          <FilaDato
            icono={Phone}
            etiqueta="Teléfono"
            valor={telefonoLegible(telefono)}
            vacio={cerrada ? "Sin leer" : "Leyendo teléfono…"}
            firme={e.telefonoAMano || firme("telefono")}
            mono
            accion={lapiz("telefono", telefono ?? (p.telefono || null))}
          />
        )}
        <FilaDato
          icono={Banknote}
          etiqueta="Pago"
          valor={pagoTexto(porPagar, monto)}
          vacio={cerrada ? "Sin leer" : "Leyendo pago…"}
          firme={firme("pago")}
          apagado={porPagar === false}
        >
          {porPagar ? <FichaCobro monto={monto} className="mt-1" /> : undefined}
        </FilaDato>
        {(p.bultos != null && p.bultos > 1) || sePuedeQuitarBulto(e.r) ? (
          <div className={FILA_LISTA}>
            <IconoFila icono={Package} />
            <span className="min-w-0 flex-1 text-[15px] font-semibold">
              Bultos {p.bultosEscaneados.length} de {p.bultos ?? 1}
            </span>
            {/* El bulto escrito de más o escaneado de más (spec 033): solo el último. */}
            {sePuedeQuitarBulto(e.r) ? (
              <button type="button" onClick={onQuitarUno} className={cn(PILDORA, "h-10 text-foreground")}>
                −1 bulto
              </button>
            ) : null}
          </div>
        ) : null}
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
          <DatosLeyendo votos={e.votos} />
        </div>
      )}
      {children}
    </>
  );
}
