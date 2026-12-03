"use client";

// Las filas de datos de una etiqueta en el escáner en vivo (spec 028): destinatario, teléfono
// y pago, con ✓ si quedaron firmes o «revisar». Salió de escaner-vivo.tsx (A7).
//
// Spec 050: el ✓ va pegado al dato (C3), el teléfono en mono y el POR PAGAR en su ficha
// amarilla; la que no está en el día lleva cada dato en una fila con su ícono (C4).

import type { ReactNode } from "react";
import { AlertTriangle, Banknote, Check, MapPin, Phone, User, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatCLP } from "@/lib/comun/format";
import { normalizarTelefono } from "@/lib/comun/telefono";
import type { ResultadoVotos } from "@/lib/encomiendas/lectura/etiqueta/votos";

export function Dato({
  valor,
  firme,
  vacio,
  accion,
  mono = false,
  apagado = false,
  icono: Icono,
}: {
  valor: string | null;
  firme: boolean;
  vacio: string;
  accion?: ReactNode;
  mono?: boolean;
  /** Un dato que no pide nada («No se cobra»): en gris. */
  apagado?: boolean;
  /** En una fila con su ícono (C4). */
  icono?: LucideIcon;
}) {
  const texto = (
    <>
      <span className={cn("min-w-0 truncate", valor && mono && "font-mono font-semibold", (!valor || apagado) && "text-muted")}>{valor ?? vacio}</span>
      {valor && firme ? <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Leído" /> : null}
      {valor && !firme ? (
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-warn">
          <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
          revisar
        </span>
      ) : null}
      {accion ? <span className="ml-auto shrink-0">{accion}</span> : null}
    </>
  );
  if (Icono) {
    return (
      <p className="flex min-h-12 items-center gap-3 border-t border-divider py-2 text-[15px] font-semibold first:border-t-0">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
          <Icono className="h-4 w-4" />
        </span>
        {texto}
      </p>
    );
  }
  return <p className={cn("flex min-h-6 items-center gap-1.5 text-[15px] font-medium", accion && "-my-1")}>{texto}</p>;
}

/** «+56 9 1234 5678», como en la parada (C3); lo que no es un teléfono, tal cual. */
export const telefonoLegible = (t: string | null) => {
  if (!t) return null;
  const n = normalizarTelefono(t);
  return n.ok ? n.telefono.legible : t;
};

export const pagoTexto = (porPagar: boolean | null, monto: number | null) =>
  porPagar === null ? null : !porPagar ? "No se cobra" : monto != null ? `POR PAGAR ${formatCLP(monto)}` : "POR PAGAR · monto por revisar";

/** El pago: POR PAGAR en la ficha amarilla de cobro (como en la parada), «No se cobra» en gris. */
export function DatoPago({
  porPagar,
  monto,
  firme,
  vacio,
  icono,
}: {
  porPagar: boolean | null;
  monto: number | null;
  firme: boolean;
  vacio: string;
  icono?: LucideIcon;
}) {
  // Sin ✓, como en el diseño: sin el monto firme la ficha ya dice «monto por revisar».
  if (porPagar && !icono) {
    return (
      <p className="flex">
        <span className="rounded-lg border border-cobro-borde bg-cobro-bg px-2.5 py-1 text-sm font-extrabold text-cobro">{pagoTexto(true, monto)}</span>
      </p>
    );
  }
  return <Dato valor={pagoTexto(porPagar, monto)} firme={firme} vacio={vacio} apagado={porPagar === false} icono={icono} />;
}

/** Lo que van diciendo los cuadros, antes de guardarse (solo lo firme lleva ✓). `telefono`:
 *  el corregido con ✎, que manda sobre lo que se lee. `conIconos`: la etiqueta que no está en
 *  el día (C4), con la dirección y cada dato en su fila. */
export function DatosLeyendo({
  votos,
  conIconos = false,
  telefono,
  accionTelefono,
}: {
  votos: ResultadoVotos | null;
  conIconos?: boolean;
  telefono?: string | null;
  accionTelefono?: ReactNode;
}) {
  const l = votos?.lectura;
  const firme = (d: string) => Boolean(l && !l.dudosos.includes(d));
  return (
    <>
      <Dato valor={l?.destinatario ?? null} firme={firme("destinatario")} vacio="Leyendo destinatario…" icono={conIconos ? User : undefined} />
      {telefono ? (
        <Dato valor={telefonoLegible(telefono)} firme vacio="" mono accion={accionTelefono} icono={conIconos ? Phone : undefined} />
      ) : (
        <Dato
          valor={telefonoLegible(l?.telefono ?? null)}
          firme={firme("telefono")}
          vacio="Leyendo teléfono…"
          mono
          accion={accionTelefono}
          icono={conIconos ? Phone : undefined}
        />
      )}
      {conIconos && l?.direccion ? <Dato valor={l.direccion} firme={firme("direccion")} vacio="" icono={MapPin} /> : null}
      <DatoPago
        porPagar={l?.porPagar ?? null}
        monto={l?.montoPorPagar ?? null}
        firme={firme("pago")}
        vacio="Leyendo pago…"
        icono={conIconos ? Banknote : undefined}
      />
    </>
  );
}
