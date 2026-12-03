"use client";

// Prender y apagar la cámara del escáner en vivo (spec 028), y su linterna. Salió de
// use-escaner-vivo.ts (A7), que decide qué hacer con cada cuadro.
//
//   · La cámara se prende UNA vez al abrir: los cuadros llegan a la última versión de
//     alCuadro por una referencia, así un nuevo dibujo de la pantalla no la reinicia.
//   · Mientras se escribe la OF queda apagada: abrir o cerrar el teclado con la cámara viva
//     traba la GPU de la WebView varios segundos y Android cierra ARES por no responder (ANR
//     medido en el teléfono del conductor, 2026-11-09; con la cámara sola o el teclado solo,
//     fluido).
//   · La página transparente sobre la cámara y, detrás, nada: la pantalla del día invisible
//     trababa cada redibujo (tema-dashund.css, camara-sola; fotos del dueño, 2026-11-25).

import { useCallback, useEffect, useRef, useState } from "react";
import { iniciarEscanerVivo, linternaViva, type CamaraViva, type CuadroVivo } from "@/lib/nativo/escaner-vivo";

/** Después de escribir la OF, la cámara vuelve cuando el teclado ya bajó. */
export const ESPERA_TECLADO_MS = 800;

/** `hacer` cuando el teclado ya bajó: si hay un campo escribiéndose, se suelta y se espera
 *  ESPERA_TECLADO_MS. Para lo que prende una cámara (el visor de «Cargar guía», revisión 2026-12-03). */
export function trasElTeclado(hacer: () => void): void {
  const activo = document.activeElement;
  if (!(activo instanceof HTMLTextAreaElement || activo instanceof HTMLInputElement)) return hacer();
  activo.blur();
  window.setTimeout(hacer, ESPERA_TECLADO_MS);
}
const CLASES_CAMARA = ["camara-viva", "camara-sola"];

export function useCamaraViva({
  pausada,
  alCuadro,
  alEmpezar,
  alPrender,
  alFallar,
}: {
  pausada: boolean;
  alCuadro: (c: CuadroVivo) => void;
  /** Justo antes de pedir la cámara (cada vez que vuelve). */
  alEmpezar: () => void;
  /** La cámara quedó prendida, con lo que sabe hacer. */
  alPrender: (camara: CamaraViva) => void;
  alFallar: (motivo: string) => void;
}) {
  const [camara, setCamara] = useState<CamaraViva | null>(null);
  /** La cámara está prendida o prendiéndose: el teclado se abre recién cuando se apagó. Desde que
   *  empieza a prender: un ✎ tocado mientras arrancaba subía el teclado con la cámara a medio
   *  prender (revisión 2026-12-03). */
  const [enVivo, setEnVivo] = useState(false);
  const [linterna, setLinterna] = useState(false);
  /** Por qué no abrió la cámara (null: abrió o se está abriendo). */
  const [sinCamara, setSinCamara] = useState<string | null>(null);
  const avisos = useRef({ alCuadro, alEmpezar, alPrender, alFallar });
  useEffect(() => {
    avisos.current = { alCuadro, alEmpezar, alPrender, alFallar };
  }, [alCuadro, alEmpezar, alPrender, alFallar]);

  const yaPrendio = useRef(false);
  // Sin cámara no se vuelve a pedir al cerrar el teclado: fallaría de nuevo y taparía la OF
  // escrita. Se reintenta al volver a abrir el escáner (sin el escáner de Google, la OF
  // escrita es la salida; dueño, 2026-12-02).
  const fallo = useRef(false);
  useEffect(() => {
    if (pausada || fallo.current) return;
    let vivo = true;
    let prendida: Promise<(() => Promise<void>) | null> = Promise.resolve(null);
    const prender = () => {
      document.documentElement.classList.add(...CLASES_CAMARA);
      avisos.current.alEmpezar();
      setEnVivo(true);
      // Pausada (teclado), la cámara nativa tarda en apagarse: lo que siga llegando no se lee (otra
      // caja cambiaba la tarjeta y soltaba la corrección recién abierta; revisión 2026-12-03).
      prendida = iniciarEscanerVivo((c) => vivo && avisos.current.alCuadro(c), { foto: "cuadro" }).then(
        (r) => {
          if (vivo) {
            yaPrendio.current = true;
            setCamara(r.camara);
            avisos.current.alPrender(r.camara);
          }
          return r.apagar;
        },
        (e: unknown) => {
          if (vivo) {
            setEnVivo(false);
            document.documentElement.classList.remove(...CLASES_CAMARA);
            const motivo = e instanceof Error && /permiso/.test(e.message) ? "Sin permiso de cámara." : "No se pudo abrir la cámara.";
            fallo.current = true;
            setSinCamara(motivo);
            avisos.current.alFallar(motivo);
          }
          return null;
        },
      );
    };
    const espera = yaPrendio.current ? setTimeout(prender, ESPERA_TECLADO_MS) : null;
    if (!espera) prender();
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
      document.documentElement.classList.remove(...CLASES_CAMARA);
      setLinterna(false);
      void prendida.then((apagar) => apagar?.()).finally(() => setEnVivo(false));
    };
  }, [pausada]);

  const alternarLinterna = useCallback(async () => {
    if (await linternaViva(!linterna)) setLinterna(!linterna);
  }, [linterna]);

  return { camara, enVivo, linterna, alternarLinterna, sinCamara };
}
