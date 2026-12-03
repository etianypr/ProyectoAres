"use client";

// Los datos de una etiqueta en el escáner en vivo (spec 028): destinatario, teléfono y pago,
// con ✓ si quedaron firmes o «revisar». Salió de escaner-vivo.tsx (A7).
//
// Spec 050: la que no está en el día lleva cada dato en una fila con su ícono (C4); el
// teléfono va en mono y el POR PAGAR en su ficha amarilla (también en la lista de panel-vivo.tsx).

import { AlertTriangle, Banknote, Check, MapPin, Phone, User, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { formatCLP } from "@/lib/comun/format";
import { normalizarTelefono } from "@/lib/comun/telefono";
import type { ResultadoVotos } from "@/lib/encomiendas/lectura/etiqueta/votos";

/** ✓ si el dato quedó firme; si no, «revisar». Sin dato, nada. */
export function MarcaDato({ valor, firme }: { valor: string | null; firme: boolean }) {
  if (!valor) return null;
  if (firme) return <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Leído" />;
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-warn">
      <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
      revisar
    </span>
  );
}

function Dato({
  valor,
  firme,
  vacio,
  mono = false,
  apagado = false,
  icono: Icono,
}: {
  valor: string | null;
  firme: boolean;
  vacio: string;
  mono?: boolean;
  /** Un dato que no pide nada («No se cobra»): en gris. */
  apagado?: boolean;
  icono: LucideIcon;
}) {
  return (
    <p className="flex min-h-12 items-center gap-3 border-t border-divider py-2 text-[15px] font-semibold first:border-t-0">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
        <Icono className="h-4 w-4" />
      </span>
      <span className={cn("min-w-0 truncate", valor && mono && "font-mono font-semibold", (!valor || apagado) && "text-muted")}>{valor ?? vacio}</span>
      <MarcaDato valor={valor} firme={firme} />
    </p>
  );
}

/** «+56 9 1234 5678», como en la parada (C3); lo que no es un teléfono, tal cual. */
export const telefonoLegible = (t: string | null) => {
  if (!t) return null;
  const n = normalizarTelefono(t);
  return n.ok ? n.telefono.legible : t;
};

export const pagoTexto = (porPagar: boolean | null, monto: number | null) =>
  porPagar === null ? null : !porPagar ? "No se cobra" : monto != null ? `POR PAGAR ${formatCLP(monto)}` : "POR PAGAR · monto por revisar";

/** POR PAGAR en la ficha amarilla de cobro, como en la parada. Sin ✓: sin el monto firme ya
 *  dice «monto por revisar». */
export function FichaCobro({ monto, className }: { monto: number | null; className?: string }) {
  return (
    <span className={cn("inline-flex rounded-lg border border-cobro-borde bg-cobro-bg px-2.5 py-1 text-sm font-extrabold text-cobro", className)}>
      {pagoTexto(true, monto)}
    </span>
  );
}

/** C4: lo que van diciendo los cuadros de la etiqueta que no está en el día, con la dirección y
 *  cada dato en su fila (solo lo firme lleva ✓). */
export function DatosLeyendo({ votos }: { votos: ResultadoVotos | null }) {
  const l = votos?.lectura;
  const firme = (d: string) => Boolean(l && !l.dudosos.includes(d));
  return (
    <>
      <Dato valor={l?.destinatario ?? null} firme={firme("destinatario")} vacio="Leyendo destinatario…" icono={User} />
      <Dato valor={telefonoLegible(l?.telefono ?? null)} firme={firme("telefono")} vacio="Leyendo teléfono…" mono icono={Phone} />
      {l?.direccion ? <Dato valor={l.direccion} firme={firme("direccion")} vacio="" icono={MapPin} /> : null}
      <Dato
        valor={pagoTexto(l?.porPagar ?? null, l?.montoPorPagar ?? null)}
        firme={firme("pago")}
        vacio="Leyendo pago…"
        apagado={l?.porPagar === false}
        icono={Banknote}
      />
    </>
  );
}
