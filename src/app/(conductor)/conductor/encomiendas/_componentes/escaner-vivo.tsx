"use client";

// Cargar el auto con el escáner en vivo (spec 028, maqueta aprobada 2026-11-08):
// la cámara queda abierta y cada etiqueta se lee sola —«PARADA n de N», bultos,
// nombre, teléfono y pago—; vibra y pita cuando queda leída, y se pasa a la
// siguiente sin tocar. Lo que hay que decidir (fuera de la guía, otra dirección;
// no son ⚠, spec 049) pausa la lectura ahí mismo, con sus botones. El
// estado vive en use-escaner-vivo.ts. Es el único escáner de etiquetas: el de Google
// salió (dueño, 2026-12-02: «quiero eliminarlo por completo»). Sin cámara (sin permiso,
// fuera de la APK) se ingresa la OF a mano.
//
// Spec 050 (C2–C6, C9–C11): lo que se lee va en blanco; lo leído y lo que no está en el día,
// con la cabecera blanca y tarjetas sobre crema (panel-vivo.tsx). Escribiendo, la cámara
// está apagada y no se dibuja el recuadro.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CameraOff, Flashlight, FlashlightOff, Loader2, PackageCheck, PackagePlus, X } from "lucide-react";
import { Campo } from "@/components/ui/campo";
import { cn } from "@/lib/comun/utils";
import { normalizarTelefono } from "@/lib/comun/telefono";
import { leerCodigoEtiqueta } from "@/lib/encomiendas/lectura/codigo-barras";
import { formatoOf } from "@/lib/encomiendas/paquete";
import type { DatoAMano } from "../_hooks/estado-escaner-vivo";
import { soloLaOf, type EtiquetaParaPedido } from "../_hooks/guardar-etiqueta-viva";
import { textoOtraParada } from "../_hooks/otra-parada";
import { useAtrasPropio } from "../_hooks/use-atras-propio";
import { useEscanerVivo } from "../_hooks/use-escaner-vivo";
import { useZonaLibre } from "../_hooks/use-zona-libre";
import { fichaEsperado, type PaqueteEsperado } from "./aviso-otra-parada";
import { BOTON_ICONO, BOTON_MARCA, BOTON_PRINCIPAL, BOTON_TEXTO, CHICO } from "./botones";
import { ElegirDireccion } from "./elegir-direccion";
import { EtiquetaViva, NoEstaViva } from "./panel-vivo";

/** Lo mínimo que se ve el aviso de «Agregar como pedido» al volver al escáner. */
const MS_AVISO_FIJO = 4000;

export function EscanerVivo({
  fecha,
  esperado = null,
  aviso = null,
  avance,
  onCerrar,
  onCambio,
  onAgregarPedido,
}: {
  fecha: string;
  /** Abierto desde la parada: el paquete que se espera (spec 033). */
  esperado?: PaqueteEsperado | null;
  /** De vuelta de «Agregar como pedido»: qué pasó con ese pedido, hasta leer otra etiqueta. */
  aviso?: string | null;
  avance: { escaneados: number; total: number };
  onCerrar: () => void;
  onCambio: () => void;
  /** La OF no está en el día: el pedido nuevo con lo leído de la etiqueta. */
  onAgregarPedido: (e: EtiquetaParaPedido) => void;
}) {
  const [escribiendo, setEscribiendo] = useState(false);
  const [agregando, setAgregando] = useState(false);
  /** ✎ del teléfono o del nombre: qué dato, de qué pedido (el de la tarjeta en que se tocó; la
   *  etiqueta en curso puede cambiar mientras) y lo que se va escribiendo. null: sin corregir. */
  const [correccion, setCorreccion] = useState<{ dato: DatoAMano; de: string; valor: string } | null>(null);
  const [errorCorreccion, setErrorCorreccion] = useState<string | null>(null);
  const campoCorreccion = useRef<HTMLInputElement>(null);
  const corrigiendo = correccion !== null;
  // El recuadro de la cámara: ahí enfoca la APK mientras falta leer el nombre o el teléfono.
  const recuadro = useRef<HTMLDivElement>(null);
  const nadaEncima = useRef<HTMLElement>(null);
  const zonaDelRecuadro = useZonaLibre(recuadro, nadaEncima, nadaEncima);
  const { estado, camara, enVivo, sinCamara, linterna, alternarLinterna, seguir, oferta, avisoDireccion, quitarUno, escribir, paraPedido, corregirDato } =
    useEscanerVivo({
      fecha,
      onCambio,
      // Con el teclado arriba la cámara se apaga (ANR, use-camara-viva.ts).
      pausada: escribiendo || corrigiendo,
      zonaDelRecuadro,
    });
  const [codigoEscrito, setCodigoEscrito] = useState("");
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);
  const campoOf = useRef<HTMLInputElement>(null);
  // El aviso del pedido agregado se va con la primera etiqueta: después hablaría de otra caja. Pero
  // no antes de unos segundos: la primera suele ser la misma caja recién agregada, todavía frente
  // a la cámara, y el aviso se iba sin alcanzar a leerse (revisión 2026-12-02).
  const [avisoVisible, setAvisoVisible] = useState(aviso);
  // «Agregar como pedido» espera la foto (hasta 4 s): cerrado entretanto, no abre el formulario.
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  const [avisoFijo, setAvisoFijo] = useState(aviso != null);
  useEffect(() => {
    if (!avisoFijo) return;
    const reloj = window.setTimeout(() => setAvisoFijo(false), MS_AVISO_FIJO);
    return () => window.clearTimeout(reloj);
  }, [avisoFijo]);
  const sinEtiqueta = estado.tipo === "buscando" || estado.tipo === "prendiendo" || estado.tipo === "sinCamara";
  if (avisoVisible && !avisoFijo && !sinEtiqueta) setAvisoVisible(null);
  // La tarjeta de «otra dirección» tapa el campo de la OF: el campo se cierra (si no, la cámara
  // quedaba apagada en negro hasta decidir). Ajuste al dibujar, sin efecto.
  if (escribiendo && estado.tipo === "otraDireccion") {
    setEscribiendo(false);
    setCodigoEscrito("");
    setErrorCodigo(null);
  }

  // El teclado sube recién con la cámara apagada (use-escaner-vivo, «pausada»).
  useEffect(() => {
    if (escribiendo && !enVivo) campoOf.current?.focus();
  }, [escribiendo, enVivo]);

  // ✕ del campo y atrás mientras se escribe: vuelve a la cámara sin cerrar el
  // escáner (spec 033, vivo-limites). Antes atrás cerraba todo.
  function dejarDeEscribir() {
    campoOf.current?.blur();
    setErrorCodigo(null);
    setCodigoEscrito("");
    setEscribiendo(false);
  }
  useAtrasPropio(escribiendo, dejarDeEscribir);

  // ✎ del teléfono (dueño, 2026-11-26: «la lectura de teléfono es dudosa») y del nombre (dueño,
  // 2026-12-03). El teclado sube recién con la cámara apagada, como al ingresar la OF.
  useEffect(() => {
    if (corrigiendo && !enVivo) campoCorreccion.current?.focus();
  }, [corrigiendo, enVivo]);
  function dejarDeCorregir() {
    campoCorreccion.current?.blur();
    setErrorCorreccion(null);
    setCorreccion(null);
  }
  useAtrasPropio(corrigiendo, dejarDeCorregir);
  function corregir(dato: DatoAMano, actual: string | null, pedidoId: string) {
    // Un error de una corrección anterior soltada a medio guardar no se arrastra a esta.
    setErrorCorreccion(null);
    if (dato === "nombre") return setCorreccion({ dato, de: pedidoId, valor: actual ?? "" });
    const t = normalizarTelefono(actual);
    // El +56 9 va fijo al lado del campo (C10): se escribe solo el resto, como en Nuevo pedido.
    setCorreccion({ dato, de: pedidoId, valor: t.ok ? t.telefono.legible.replace(/^\+56\s*9\s*/, "") : (actual ?? "") });
  }
  async function guardarCorreccion() {
    if (!correccion) return;
    let valor = correccion.valor.trim();
    if (correccion.dato === "telefono") {
      const t = normalizarTelefono(valor);
      if (!t.ok) return setErrorCorreccion(t.motivo);
      valor = t.telefono.e164;
    }
    if (!valor) return;
    if (!(await corregirDato(correccion.dato, valor, correccion.de))) return setErrorCorreccion("No se pudo guardar. Vuelve a intentarlo.");
    dejarDeCorregir();
  }
  // Se edita en la tarjeta de la etiqueta (panel-vivo.tsx): si a la vista queda otra cosa (otra
  // caja, la oferta de otra dirección), la edición se suelta. Ajuste al dibujar, sin efecto.
  const editandoEsta = estado.tipo === "etiqueta" && estado.r.pedido.id === correccion?.de;
  if (correccion && !editandoEsta) {
    setCorreccion(null);
    setErrorCorreccion(null);
  }

  function buscar() {
    if (!escribir(codigoEscrito)) {
      setErrorCodigo("El código no corresponde a una etiqueta de Starken.");
      return;
    }
    // Lo escrito se queda: si la OF no está en el día (un dígito mal), «Escribir
    // la OF» la trae de vuelta para corregirla, sin escribirla entera de nuevo
    // (terreno 2026-11-14).
    campoOf.current?.blur();
    setErrorCodigo(null);
    setEscribiendo(false);
  }

  /** «Escribir la OF»: vacío, salvo con una OF que no está en el día (leída o
   *  escrita): viene puesta, para cambiarle solo el dígito malo («270…» por
   *  «280…») en vez de escribirla entera (terreno 2026-11-14). */
  function abrirEscribir() {
    if (estado.tipo !== "noEsta") setCodigoEscrito("");
    else if (leerCodigoEtiqueta(codigoEscrito)?.of !== estado.of) setCodigoEscrito(formatoOf(estado.of));
    setEscribiendo(true);
  }

  if (typeof document === "undefined") return null;

  const tecleando = escribiendo || corrigiendo;
  // La etiqueta (leyéndose, leída o editándose) y lo que no está en el día van sobre crema con su cabecera
  // blanca (C3, C4, C10); la otra parada y los avisos, en blanco.
  const crema =
    corrigiendo ||
    (!escribiendo &&
      (estado.tipo === "noEsta" || (estado.tipo === "etiqueta" && !textoOtraParada(esperado, estado.r))));

  return createPortal(
    // Sin cámara la página de atrás vuelve a verse (camara-viva sale): fondo oscuro, como C9,
    // también con la OF ya escrita a la vista.
    <div
      className={cn("capa-camara fixed inset-0 z-pantalla flex flex-col", (tecleando || sinCamara) && "bg-black")}
      role="dialog"
      aria-modal="true"
      aria-label="Cargar vehículo"
    >
      <div className="flex items-center gap-2 bg-black/60 pb-3 pl-4 pr-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold">{esperado ? "Escanear etiqueta" : "Cargar vehículo"}</h2>
        {esperado ? (
          <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[13px] font-semibold">{fichaEsperado(esperado)}</span>
        ) : avance.total > 0 ? (
          <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[13px] font-semibold tabular-nums">
            {avance.escaneados} de {avance.total}
          </span>
        ) : null}
        {camara?.linterna && !tecleando ? (
          <button
            type="button"
            onClick={() => void alternarLinterna()}
            aria-label={linterna ? "Apagar linterna" : "Encender linterna"}
            aria-pressed={linterna}
            className="flex h-11 w-11 items-center justify-center rounded-full"
          >
            {linterna ? <Flashlight className="h-5 w-5" /> : <FlashlightOff className="h-5 w-5" />}
          </button>
        ) : null}
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-full">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* min-h-0: con el teclado arriba el recuadro se achica y la tarjeta queda entera. */}
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        {escribiendo ? null : sinCamara ? (
          // C9: sin cámara, el recuadro punteado.
          <div className="flex aspect-[4/3] w-full max-w-sm flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/35 text-white/75">
            <CameraOff className="h-8 w-8" />
            <span className="text-sm font-semibold">Cámara no disponible</span>
          </div>
        ) : (
          // Corrigiendo el nombre o el teléfono el recuadro sigue ahí, con la cámara en pausa (el
          // teclado con la cámara viva traba ARES, use-camara-viva.ts): es la misma pantalla.
          <div
            ref={recuadro}
            className={cn(
              "flex aspect-[4/3] max-h-full w-full max-w-sm items-center justify-center rounded-2xl border-2 border-white/70",
              estado.tipo === "otraDireccion" && "bg-black/25",
              // Con el teclado el recuadro queda casi sin alto y su borde tachaba el texto: solo el texto.
              corrigiendo && "border-transparent",
            )}
          >
            {corrigiendo ? <span className="text-sm font-semibold text-white/75">Cámara en pausa</span> : null}
          </div>
        )}
      </div>

      <div
        className={cn(
          // Si con el teclado no cabe, la tarjeta se achica dentro de la columna y se desplaza: el
          // campo queda a la vista (con un tope fijo, a 360 × 640 quedaba bajo el borde).
          "flex min-h-0 flex-col gap-2.5 overflow-y-auto rounded-t-hoja px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          crema ? "bg-background" : "bg-card pt-[18px]",
        )}
      >
        {avisoVisible && !tecleando ? (
          <p
            role="status"
            className={cn(
              "flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-medium",
              avisoVisible === "Pedido agregado" ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn",
            )}
          >
            <PackageCheck className="mt-0.5 h-4 w-4 shrink-0" />
            {avisoVisible}
          </p>
        ) : null}

        {estado.tipo === "prendiendo" && !tecleando ? (
          <p className="flex items-center gap-2 py-3 text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Iniciando cámara…
          </p>
        ) : null}

        {sinCamara && (estado.tipo === "sinCamara" || estado.tipo === "buscando") && !tecleando ? (
          <p className="pt-1 text-sm font-semibold">{sinCamara}</p>
        ) : null}

        {estado.tipo === "buscando" && !sinCamara && !tecleando ? <p className="py-3 text-muted">No se detecta etiqueta.</p> : null}

        {estado.tipo === "etiqueta" && !escribiendo ? (
          <EtiquetaViva
            e={estado}
            esperado={esperado}
            avisoDireccion={avisoDireccion}
            edicion={
              correccion && editandoEsta
                ? {
                    dato: correccion.dato,
                    valor: correccion.valor,
                    error: errorCorreccion,
                    onCambiar: (valor) => setCorreccion((c) => (c ? { ...c, valor } : c)),
                    onGuardar: () => void guardarCorreccion(),
                  }
                : null
            }
            campo={campoCorreccion}
            onCorregir={(dato, actual) => corregir(dato, actual, estado.r.pedido.id)}
            onQuitarUno={() => void quitarUno(estado.r)}
            sinCamara={sinCamara != null}
          />
        ) : null}

        {estado.tipo === "noEsta" && !tecleando ? (
          <NoEstaViva e={estado} sinCamara={sinCamara != null}>
            <button
              type="button"
              disabled={agregando}
              onClick={async () => {
                setAgregando(true);
                const leido = await paraPedido().catch(() => null);
                if (montado.current) onAgregarPedido(leido ?? soloLaOf(estado.of));
              }}
              className={BOTON_PRINCIPAL}
            >
              {agregando ? <Loader2 className="h-5 w-5 animate-spin" /> : <PackagePlus className="h-5 w-5" />}
              Agregar como pedido
            </button>
            <button type="button" disabled={agregando} onClick={seguir} className={BOTON_MARCA}>
              Seguir escaneando
            </button>
          </NoEstaViva>
        ) : null}

        {/* Una opción, no un ⚠ (spec 049): solo se elige entre las dos direcciones (dueño,
            2026-12-01) y la decisión queda guardada en el pedido. */}
        {estado.tipo === "otraDireccion" ? (
          <>
            {oferta.error ? <p className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">{oferta.error}</p> : null}
            <ElegirDireccion
              etiqueta={estado.direccion}
              guia={estado.r.pedido.direccion}
              ocupado={oferta.ocupado}
              onEtiqueta={() => void oferta.usar(estado.r.pedido, estado.direccion)}
              onGuia={() => void oferta.mantener(estado.r.pedido)}
            />
          </>
        ) : null}

        {/* Con la oferta a la vista no se escribe otra OF: quedaría sin elegir. Sin cámara, es
            la única forma de cargar (C9 traía «Usar escáner de Google», que salió). */}
        {estado.tipo !== "prendiendo" && estado.tipo !== "otraDireccion" && !corrigiendo ? (
          escribiendo ? (
            // C6: la cámara apagada y el campo arriba del teclado.
            <div className="flex flex-col gap-2.5 pt-1">
              {errorCodigo ? <p className="text-sm font-medium text-danger">{errorCodigo}</p> : null}
              <Campo
                ref={campoOf}
                fin={
                  <button type="button" onClick={dejarDeEscribir} aria-label="Volver a la cámara" className={cn("-mr-1", BOTON_ICONO)}>
                    <X className="h-5 w-5" />
                  </button>
                }
                etiqueta="OF"
                inputMode="numeric"
                value={codigoEscrito}
                onChange={(e) => setCodigoEscrito(e.target.value)}
                placeholder="123 456 789"
                enterKeyHint="search"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && codigoEscrito.trim()) buscar();
                }}
                className="font-mono text-lg font-semibold tabular-nums"
              />
              <button type="button" disabled={!codigoEscrito.trim()} onClick={buscar} className={BOTON_MARCA}>
                Buscar esta OF
              </button>
            </div>
          ) : (
            // Sin cámara es lo principal: el único camino para cargar (salvo con la OF fuera del día,
            // donde manda «Agregar como pedido»).
            <button
              type="button"
              onClick={abrirEscribir}
              className={sinCamara && estado.tipo !== "noEsta" ? BOTON_PRINCIPAL : cn(BOTON_TEXTO, CHICO)}
            >
              {estado.tipo === "noEsta" ? "Corregir OF" : "Ingresar OF"}
            </button>
          )
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
