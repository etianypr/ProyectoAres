"use client";

// Lo de arriba del mapa: el menú, escanear, el resumen del día y los avisos del
// GPS (sale de pantalla.tsx, spec 002 T037). El cartel de maniobras se fue con
// la navegación de ARES: guía Google Maps (spec 020).

import { Check, RotateCw, ScanLine, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/comun/utils";
import { BotonMenu } from "./menu-lateral";
import { BOTON_REDONDO } from "./botones";
import { SelloResultado } from "./sello-resultado";

/** La caja del carril de arriba del mapa. */
const CAJA_CARRIL = "flex items-center gap-2.5 rounded-2xl bg-card px-3.5 py-2 shadow-float";

// Cómo va el día, para el carril de arriba del mapa. Vive arriba y no en la hoja porque es el
// único dato que el conductor quiere de reojo, sin abrir nada. Se dibuja SIEMPRE que haya ruta.
//
// Como lo dibujó el dueño (2026-12-02): a la izquierda, una bajo otra, entregadas (✓), dejadas
// como pendiente (↻, el ícono de esa salida) y no entregadas (✕), también en 0; a la derecha,
// tras una raya, el total en grande con «paradas» debajo. Lo que falta no se escribe: es el total
// menos ✓ y ✕ (las ↻ siguen pendientes, se cuentan entre las que faltan).
// La cifra que sube salta y suelta un «+1» (dueño, 2026-12-02, con el sello de sello-resultado.tsx).
export function ResumenDelDia({
  entregadas,
  postergadas,
  noEntregadas,
  total,
}: {
  entregadas: number;
  postergadas: number;
  noEntregadas: number;
  total: number;
}) {
  // Cuántas veces subió cada cifra: la clave que reinicia su salto. Se compara con lo anterior al
  // dibujar (no en un efecto), y bajar (un «Deshacer») no salta.
  const valores = [entregadas, postergadas, noEntregadas];
  const [previos, setPrevios] = useState(valores);
  const [saltos, setSaltos] = useState([0, 0, 0]);
  if (valores.some((v, i) => v !== previos[i])) {
    setPrevios(valores);
    setSaltos(saltos.map((s, i) => (valores[i] > previos[i] ? s + 1 : s)));
  }
  const filas = [
    { Icono: Check, n: entregadas, clase: "text-ok", nombre: ["entregada", "entregadas"] },
    { Icono: RotateCw, n: postergadas, clase: "text-warn", nombre: ["dejada como pendiente", "dejadas como pendiente"] },
    { Icono: X, n: noEntregadas, clase: "text-danger", nombre: ["no entregada", "no entregadas"] },
  ];
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <ul className="flex flex-col gap-0.5 text-xs font-bold tabular-nums">
        {filas.map(({ Icono, n, clase, nombre }, i) => (
          <li key={nombre[1]} aria-label={`${n} ${nombre[n === 1 ? 0 : 1]}`} className={cn("relative flex items-center gap-1 leading-4", clase)}>
            <Icono aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
            <span key={saltos[i]} className={cn(saltos[i] > 0 && "cifra-salta")}>
              {n}
            </span>
            {saltos[i] > 0 ? (
              <span key={`mas-${saltos[i]}`} aria-hidden className="cifra-mas pointer-events-none absolute left-full ml-0.5 opacity-0">
                +1
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <span aria-hidden className="w-px self-stretch bg-separator" />
      <p className="flex flex-col items-center">
        <span className="text-[26px] font-extrabold leading-none tabular-nums">{total}</span>
        <span className="text-xs font-medium text-muted">{total === 1 ? "parada" : "paradas"}</span>
      </p>
    </div>
  );
}

export function CarrilSuperior({
  altoNotificaciones,
  onAbrirMenu,
  onEscanear,
  resumen,
  errorUbicacion,
  señalDebil,
}: {
  /** Lo que ocupan los avisos de arriba: el carril se corre para abajo. */
  altoNotificaciones: number;
  onAbrirMenu: () => void;
  /** null = no hay pedidos que escanear. */
  onEscanear: (() => void) | null;
  /** Cómo va el día (entregadas/total), o null sin ruta. */
  resumen: React.ReactNode;
  errorUbicacion: string | null;
  señalDebil: boolean;
}) {
  // Se corre para abajo lo que ocupen los avisos, en vez de quedar tapado por
  // ellos.
  return (
    <div
      className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-mapa flex flex-col gap-2 transition-[margin-top] duration-200"
      style={{ marginTop: altoNotificaciones }}
    >
      <div className="flex items-start gap-2">
        {/* Donde estaba la flecha de volver. Se fue con el hub: entrar ya no
            pasa por un menú, así que no hay nada atrás. Lo que el hub sí
            guardaba —quién está y cómo cerrar sesión— vive ahora acá adentro,
            junto con los días. */}
        <BotonMenu onAbrir={onAbrirMenu} />
        {/* Escanear la etiqueta de cada paquete (spec 005): dice su parada. */}
        {onEscanear ? (
          <button
            type="button"
            onClick={onEscanear}
            aria-label="Escanear etiqueta"
            className={cn(BOTON_REDONDO, "text-brand active:bg-background")}
          >
            <ScanLine className="h-5 w-5" />
          </button>
        ) : null}
        {resumen ? <div className={cn(CAJA_CARRIL, "ml-auto")}>{resumen}</div> : null}
      </div>
      {/* El sello al cerrar una parada: va al body, aquí solo está montado mientras se ve el mapa. */}
      <SelloResultado />

      {errorUbicacion ? (
        <p className="rounded-xl bg-warn-bg px-3 py-2 text-xs text-warn shadow-float">
          {errorUbicacion}
        </p>
      ) : señalDebil ? (
        <p className="self-start rounded-full bg-warn-bg px-3 py-1.5 text-xs text-warn shadow-float">
          GPS débil
        </p>
      ) : null}
    </div>
  );
}
