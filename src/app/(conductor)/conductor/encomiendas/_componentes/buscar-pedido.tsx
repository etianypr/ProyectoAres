"use client";

// Buscar un pedido del día por su OF o su dirección, y agregarlo si no está (dueño, 2026-12-01:
// «es inútil que me marque los paquetes que están sin escanear, preferiría un buscador por
// dirección o OF y que si no se encuentra se pueda añadir ese pedido»; «en Spoke buscas una
// dirección o OF y si no se encuentra y la dirección existe se añade una vez que eliges la
// dirección buscada»). Reemplaza a «Buscar OF» (spec 003, US3) y a las listas «Sin escanear» y
// «Faltan» de la hoja. Diseño M2 (spec 050).
//
//   · Con resultados: tocar uno abre su pedido, como antes.
//   · Una dirección que no está: las direcciones que existen (las mismas sugerencias de Nuevo
//     pedido, use-sugerencias.ts); tocar una crea el pedido y lo mete a la ruta.
//   · Una OF que no está: «Agregar pedido» abre Nuevo pedido con esa OF escrita.

import { useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, MapPin, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { buscarPedidos, esBusquedaDeOf, MIN_CARACTERES_BUSQUEDA } from "@/lib/encomiendas/buscar-pedidos";
import { formatoOf, textoReferencia } from "@/lib/encomiendas/paquete";
import { agregarPedidoDeDireccion } from "@/lib/encomiendas/local/sumar-a-ruta";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import type { SugerenciaDireccion } from "@/lib/geo/geocoding";
import { useSugerencias } from "@/components/direccion/use-sugerencias";
import { marcasDe } from "@/components/direccion/lista-sugerencias";
import { BOTON_ICONO, BOTON_PRINCIPAL, CHICO } from "./botones";
import { FICHA_CONTORNO, FICHA_SOLIDA_OK, FICHA_SOLIDA_PELIGRO } from "./fichas";
import { NumParada } from "./num-parada";
import { ICONO_CUADRADO, LISTA, SECCION, TARJETA, TEXTO_2 } from "./superficies";

/** La OF con los dígitos buscados al final, para pintarlos de naranja (M2). */
function partirOf(of: string, digitos: number): [string, string] {
  const texto = formatoOf(of);
  let quedan = digitos;
  let i = texto.length;
  while (i > 0 && quedan > 0) {
    i--;
    if (/\d/.test(texto[i])) quedan--;
  }
  return [texto.slice(0, i), texto.slice(i)];
}

const FILA_BOTON = "flex w-full gap-3 border-t border-divider p-3.5 text-left first:border-t-0 active:bg-background disabled:opacity-50";

export function BuscarPedido({
  pedidos,
  secuenciaDe,
  fecha,
  hayRuta,
  onCerrar,
  onAbrir,
  onNuevoConOf,
  onAgregado,
}: {
  pedidos: Pedido[];
  /** Número de parada de cada pedido en la ruta; los que no están, fuera de ella. */
  secuenciaDe: Map<string, number>;
  fecha: string;
  hayRuta: boolean;
  onCerrar: () => void;
  /** Abre el formulario del pedido. */
  onAbrir: (pedido: Pedido) => void;
  /** Nuevo pedido con la OF que se buscó. */
  onNuevoConOf: (of: string) => void;
  /** Se agregó la dirección elegida: el aviso para la pantalla («Agregado · parada 12»). */
  onAgregado: (aviso: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const [agregando, setAgregando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const consulta = texto.trim();
  const deOf = esBusquedaDeOf(consulta);
  const digitos = consulta.replace(/\D/g, "");
  const encontrados = buscarPedidos(pedidos, consulta);
  const corta = consulta.length < MIN_CARACTERES_BUSQUEDA;
  // Las direcciones que existen, solo cuando lo escrito no está entre los pedidos.
  const sugerencias = useSugerencias(consulta, !corta && !deOf && encontrados.length === 0);
  const sinConexion = typeof navigator !== "undefined" && !navigator.onLine;

  async function agregar(s: SugerenciaDireccion) {
    setError(null);
    setAgregando(true);
    try {
      const { parada } = await agregarPedidoDeDireccion(fecha, s);
      onAgregado(parada != null ? `Agregado · parada ${parada}` : "Pedido agregado");
    } catch {
      setError("No se pudo agregar. Vuelve a intentarlo.");
    } finally {
      setAgregando(false);
    }
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="animate-fade-in fixed inset-0 z-pantalla flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="Buscar OF o dirección">
      <header className="flex shrink-0 items-center gap-2 bg-card pb-3.5 pl-4 pr-2 pt-[max(1rem,env(safe-area-inset-top))] shadow-[0_1px_0_var(--divider)]">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[14px] border-[1.5px] border-brand bg-card px-3.5 shadow-[0_0_0_3.5px_var(--brand-ring)]">
          <Search className="h-5 w-5 shrink-0 text-brand" />
          <input
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="OF o dirección"
            aria-label="Buscar OF o dirección"
            autoComplete="off"
            className={cn(
              "min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none placeholder:font-sans placeholder:font-normal placeholder:text-muted/60",
              deOf && "font-mono tabular-nums",
            )}
          />
        </label>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className={BOTON_ICONO}>
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        {corta ? (
          <p className={cn(TEXTO_2, "px-1")}>Al menos {MIN_CARACTERES_BUSQUEDA} caracteres.</p>
        ) : encontrados.length > 0 ? (
          <>
            <h2 className={SECCION}>{encontrados.length === 1 ? "1 resultado" : `${encontrados.length} resultados`}</h2>
            <ul className={LISTA}>
              {encontrados.map(({ pedido: p, por }) => {
                const secuencia = secuenciaDe.get(p.id);
                const referencia = textoReferencia(p.referencia);
                const [inicioOf, finOf] = p.of ? partirOf(p.of, por === "of" ? digitos.length : 0) : ["", ""];
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => onAbrir(p)} className={cn(FILA_BOTON, "items-start")}>
                      {secuencia != null ? (
                        <NumParada ok={p.resultado === "entregado"}>{secuencia}</NumParada>
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-campo bg-card font-mono text-lg font-bold text-muted shadow-[inset_0_0_0_1.5px_var(--border-strong)]">
                          —
                        </span>
                      )}
                      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                        <span className="font-mono text-[15px] font-bold tabular-nums">
                          {p.of ? (
                            <>
                              OF {inicioOf}
                              <span className="text-brand">{finOf}</span>
                            </>
                          ) : (
                            "OF"
                          )}
                        </span>
                        {referencia ? <span className="text-[13px] font-bold text-brand">{referencia}</span> : null}
                        <span className="text-sm font-medium">{p.nombre.trim() || "Sin nombre"}</span>
                        <span className={TEXTO_2}>
                          {secuencia != null ? `Parada ${secuencia} · ` : ""}
                          {p.direccion}
                        </span>
                      </span>
                      {p.resultado === "entregado" ? (
                        <span className={cn(FICHA_SOLIDA_OK, "self-center")}>Entregado</span>
                      ) : p.resultado === "no_entregado" ? (
                        <span className={cn(FICHA_SOLIDA_PELIGRO, "self-center")}>No entregado</span>
                      ) : secuencia == null ? (
                        <span className={cn(FICHA_CONTORNO, "self-center")}>Fuera de la ruta</span>
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 self-center text-muted" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : deOf ? (
          <div className={cn(TARJETA, "flex flex-col gap-3")}>
            <p className="text-sm font-semibold">Ninguna OF de hoy termina en {digitos}</p>
            <button type="button" onClick={() => onNuevoConOf(digitos)} className={cn(BOTON_PRINCIPAL, CHICO)}>
              <Plus className="h-4 w-4" />
              Agregar pedido
            </button>
          </div>
        ) : (
          <>
            <p className={cn(TARJETA, "text-sm font-semibold")}>No está en los pedidos de hoy</p>
            <h2 className={SECCION}>{hayRuta ? "Agregar a la ruta" : "Agregar pedido"}</h2>
            {sugerencias.lista.length > 0 ? (
              <ul className={LISTA}>
                {sugerencias.lista.map((s) => (
                  <li key={s.id}>
                    <button type="button" disabled={agregando} onClick={() => void agregar(s)} className={cn(FILA_BOTON, "items-center")}>
                      <span className={ICONO_CUADRADO}>
                        <MapPin className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{s.direccion}</span>
                        {s.detalle ? <span className={cn(TEXTO_2, "block truncate")}>{s.detalle}</span> : null}
                      </span>
                      {marcasDe(s).map((m) => (
                        <span
                          key={m.texto}
                          className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", m.grave ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn")}
                        >
                          {m.texto}
                        </span>
                      ))}
                      <Plus className="h-5 w-5 shrink-0 text-brand" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn(TEXTO_2, "px-1")}>
                {sugerencias.buscando
                  ? "Buscando direcciones…"
                  : sinConexion
                    ? "Sin conexión: no se pueden buscar direcciones nuevas."
                    : sugerencias.sinResultados
                      ? "No se encontró la dirección."
                      : "Buscando direcciones…"}
              </p>
            )}
            {error ? <p className="rounded-xl bg-danger-bg px-3 py-2 text-xs text-danger">{error}</p> : null}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
