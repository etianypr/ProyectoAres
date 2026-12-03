"use client";

// ¿Se está escribiendo en un campo dentro de `ref`? Con el teclado abierto, lo que va anclado abajo
// (como «Siguientes» en «Casi listo») tapaba el campo y sus sugerencias (ensayo en el V2430,
// 2026-12-03: «cuando intento tipear en casi listo, me tapa la visión siguientes»).
//
// Atrás de Android baja el teclado sin quitarle el foco al campo: sin mirar el alto de la pantalla,
// «Siguientes» quedaba escondido hasta tocar otra cosa (revisión 2026-12-03). Si se vio achicarse
// la pantalla por el teclado y después volver, se dejó de escribir; donde el teclado no achica la
// pantalla (o en el PC), vale solo el foco, como antes.

import { useEffect, useState, type RefObject } from "react";

/** Lo que se achica la pantalla con el teclado arriba, como mínimo. */
const TECLADO_PX = 120;

const esCampo = (e: Element | null) => e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement;
const altoVisible = () => window.visualViewport?.height ?? window.innerHeight;

/** `clave`: lo que cambia cuando el campo se reemplaza (otro pedido): un campo quitado de la página
 *  no siempre avisa que perdió el foco, así que se vuelve a mirar. */
export function useEscribiendoEn(ref: RefObject<HTMLElement | null>, clave?: unknown): boolean {
  const [escribiendo, setEscribiendo] = useState(false);
  useEffect(() => {
    let maximo = altoVisible();
    let tecladoVisto = false;
    let tecladoAbajo = false;
    const revisar = () => {
      const activo = document.activeElement;
      setEscribiendo(Boolean(ref.current && esCampo(activo) && ref.current.contains(activo)) && !tecladoAbajo);
    };
    const alEntrar = () => {
      // Un campo recién tocado abre el teclado.
      tecladoAbajo = false;
      revisar();
    };
    // Al pasar de un campo a otro, «focusout» llega antes de que el foco caiga en el nuevo.
    let reloj = setTimeout(revisar, 0);
    const alSalir = () => {
      clearTimeout(reloj);
      reloj = setTimeout(revisar, 0);
    };
    const alCambiarAlto = () => {
      const alto = altoVisible();
      maximo = Math.max(maximo, alto);
      if (alto < maximo - TECLADO_PX) {
        tecladoVisto = true;
        tecladoAbajo = false;
      } else if (tecladoVisto) tecladoAbajo = true;
      revisar();
    };
    const ventana = window.visualViewport ?? window;
    document.addEventListener("focusin", alEntrar);
    document.addEventListener("focusout", alSalir);
    ventana.addEventListener("resize", alCambiarAlto);
    return () => {
      clearTimeout(reloj);
      document.removeEventListener("focusin", alEntrar);
      document.removeEventListener("focusout", alSalir);
      ventana.removeEventListener("resize", alCambiarAlto);
    };
  }, [ref, clave]);
  return escribiendo;
}
