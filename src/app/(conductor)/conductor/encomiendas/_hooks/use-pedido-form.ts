"use client";

// Lo que hace el formulario de un pedido (sale de pedido-form-local.tsx, A7; spec 050). Guarda
// en IndexedDB y solo toca la red para ubicar la dirección. Reglas:
//   1. Escribir menos: el teléfono se normaliza solo y guardar un pedido nuevo deja el
//      formulario listo para el siguiente (se cargan en tanda).
//   2. Nada dudoso entra (spec 050, dueño 2026-11-30): si la dirección aparece en dos lugares o
//      solo se halló la calle, se elige el lugar antes de guardar (resolver-direccion.tsx). Ya no
//      hay «Guardar sin ubicación» ni «Usar tal como está»: el reparto no lleva ⚠ de dirección.
//      Editando un pedido con su lugar en duda, «Guardar» espera a que se elija arriba.
//   3. Cuando ningún mapa sabe, el campo acepta un Plus Code.
//   4. Un paquete que está en la mano (la etiqueta o la OF que no estaba en el día) no se queda
//      sin guardar porque ningún mapa conoce su dirección o no hay conexión: entra Sin ubicar, con
//      su bulto y su foto, y se corrige en «Pedidos fuera de la ruta» (dueño, 2026-12-02: «si no
//      se ubicaba la dirección no se podía guardar»). Con lugares para elegir, se elige. Corregir
//      uno que ya estaba Sin ubicar tampoco se traba: si sigue sin lugar, queda Sin ubicar.

import { useEffect, useMemo, useRef, useState } from "react";
import { ubicarDireccion, type SugerenciaDireccion } from "@/lib/geo/geocoding";
import { normalizarTelefono } from "@/lib/comun/telefono";
import { guardarPedido, ofRepetida, reiniciarDisponibilidad, type Pedido } from "@/lib/encomiendas/local/almacen";
import { ofValida } from "@/lib/encomiendas/paquete";
import { lugarPorResolver } from "@/lib/encomiendas/problemas";
import { completarPedidoDeEtiqueta, type EtiquetaParaPedido } from "./guardar-etiqueta-viva";
import { avisoSinUbicar, esPaqueteEnMano } from "./paquete-en-mano";
import { cobroAGuardar, cobroInicial, type CobroNuevo } from "./por-pagar";
import { usePaqueteForm } from "../_componentes/seccion-paquete";
import type { PorResolver } from "../_componentes/resolver-direccion";

const VACIO = { nombre: "", telefono: "", direccion: "", notas: "" };


/** Lo que la vista que lo contiene necesita saber del formulario (spec 033): el teléfono
 *  escrito, si es válido, para el «Llamar» de los ⚠. */
export type CambiosForm = { telefono: string | null };

/** Dirección elegida de la lista: mientras el campo diga exactamente ese texto, esas son las
 *  coordenadas que se guardan, sin volver a buscar. */
type DireccionElegida = { texto: string; lat: number; lng: number };

/** De dónde sale un pedido nuevo: lo leído de una etiqueta que no estaba en la guía (spec 005),
 *  o la OF que se buscó y no está en el día (buscador, dueño 2026-12-01). */
export type NuevoDesde = { etiqueta?: EtiquetaParaPedido; of?: string; /** Cada apertura arma el formulario de nuevo. */ vez?: number };

export function usePedidoForm({
  pedido,
  fecha,
  etiqueta,
  ofInicial,
  onGuardado,
  onCambios,
}: {
  pedido?: Pedido;
  fecha: string;
  etiqueta?: EtiquetaParaPedido;
  /** La OF que se buscó y no estaba (buscar-pedido.tsx): el pedido nuevo parte con ella escrita. */
  ofInicial?: string;
  onGuardado: (aviso?: string | null) => void;
  onCambios?: (c: CambiosForm) => void;
}) {
  const editando = pedido != null;
  const [campos, setCampos] = useState(
    pedido
      ? { nombre: pedido.nombre, telefono: pedido.telefono, direccion: pedido.direccion, notas: pedido.notas ?? "" }
      : etiqueta
        ? // El «+56 9» va fijo delante del campo (M11): el de la etiqueta entra sin él.
          { nombre: etiqueta.nombre ?? "", telefono: (etiqueta.telefono ?? "").replace(/^\+?56\s*9\s*/, ""), direccion: etiqueta.direccion ?? "", notas: "" }
        : VACIO,
  );
  // Lo leído de la etiqueta va con el primer pedido que se guarde, no con los de la tanda.
  const [deEtiqueta, setDeEtiqueta] = useState(etiqueta ?? null);
  const [elegida, setElegida] = useState<DireccionElegida | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [porResolver, setPorResolver] = useState<PorResolver | null>(null);
  const [ofTexto, setOfTexto] = useState(pedido?.of ?? etiqueta?.of ?? ofInicial ?? "");
  const ofEscrita = ofTexto.trim();
  const of = ofValida(ofEscrita);
  // POR PAGAR, bultos y cómo es el paquete, al corregir uno (spec 033).
  const paquete = usePaqueteForm(pedido);
  // La etiqueta con POR PAGAR firme parte en «Por pagar»; si no, «No se cobra» (con la etiqueta a la
  // vista, el conductor cambia lo que haga falta).
  const [cobro, setCobro] = useState<CobroNuevo>(() => cobroInicial(etiqueta));

  function set(campo: keyof typeof VACIO, valor: string) {
    setCampos((c) => ({ ...c, [campo]: valor }));
    // Cambiar cualquier campo invalida la duda anterior.
    setPorResolver(null);
  }

  const direccionEscrita = campos.direccion.trim();
  const direccionConfirmada = elegida != null && elegida.texto === direccionEscrita;
  // El punto del mapa: lo elegido de la lista o, sin tocar la dirección, el que ya tenía.
  const puntoPreview =
    direccionConfirmada && elegida
      ? { lat: elegida.lat, lng: elegida.lng }
      : editando && pedido.direccion === direccionEscrita && pedido.lat != null && pedido.lng != null
        ? { lat: pedido.lat, lng: pedido.lng }
        : null;
  // Su lugar sigue en duda y no se cambió la dirección: se elige arriba antes de guardar. Uno Sin
  // ubicar no tiene nada que elegir arriba: se vuelve a buscar al guardar (revisión 2026-12-02).
  const lugarEnDuda = editando && pedido.direccion === direccionEscrita && lugarPorResolver(pedido) && pedido.lat != null && pedido.lng != null;
  const yaSinUbicar = editando && (pedido.lat == null || pedido.lng == null);

  // Cerrado mientras se ubicaba (hasta 12 s sin conexión), no guarda después ni cierra la ventana
  // que se abrió entretanto (revisión 2026-12-02).
  const vigente = useRef(true);
  useEffect(() => {
    vigente.current = true;
    return () => {
      vigente.current = false;
    };
  }, []);

  const telefono = useMemo(() => normalizarTelefono(campos.telefono), [campos.telefono]);
  const telefonoEscrito = campos.telefono.trim().length > 0;
  const telefonoValido = telefono.ok ? telefono.telefono.e164 : null;
  useEffect(() => {
    onCambios?.({ telefono: telefonoValido });
  }, [telefonoValido, onCambios]);
  // Editando y con un número distinto: la respuesta previa ya no es de este destinatario.
  const numeroCambiado =
    editando &&
    telefonoEscrito &&
    pedido.disponibilidad !== "pendiente_respuesta" &&
    pedido.telefono !== (telefono.ok ? telefono.telefono.e164 : campos.telefono.trim());

  // Regla 4: solo el que se abrió con el paquete (no los siguientes de la tanda).
  const paqueteEnMano = esPaqueteEnMano({ editando, conEtiqueta: deEtiqueta != null, ofInicial, of });

  /** El guardado en sí, con las coordenadas ya decididas (null: Sin ubicar, regla 4). `direccion`:
   *  la del lugar elegido entre los candidatos (el texto del campo pudo cambiar entretanto). */
  async function guardar(coord: { lat: number | null; lng: number | null }, avisoFinal: string | null, direccion = campos.direccion) {
    if (!vigente.current) return;
    const telefonoAGuardar = telefono.ok ? telefono.telefono.e164 : campos.telefono.trim();
    // Escrito o cambiado a mano (no el que trajo la etiqueta): lo que se lea después no lo pisa.
    const aMano = telefonoAGuardar !== "" && (editando ? pedido.telefono !== telefonoAGuardar : telefonoAGuardar !== (deEtiqueta?.telefono ?? ""));
    // Lo mismo el nombre (dueño, 2026-12-03).
    const nombreAGuardar = campos.nombre.trim();
    const nombreAMano = nombreAGuardar !== "" && (editando ? pedido.nombre !== nombreAGuardar : nombreAGuardar !== (deEtiqueta?.nombre ?? ""));
    // Cambió el número: lo que contestó el anterior era de otra persona (antes de guardar).
    if (editando && pedido.telefono !== telefonoAGuardar) await reiniciarDisponibilidad(pedido.id);
    // «Cobro» manda también con una etiqueta: el conductor puede corregir lo leído (revisión
    // 2026-12-01). Sin tocarlo se guarda lo leído, también «sin leer» (dueño, 2026-12-02).
    const cobroNuevo = deEtiqueta
      ? { ...cobroAGuardar(cobro, deEtiqueta.montoPorPagar), ...(deEtiqueta.bultos ? { bultos: deEtiqueta.bultos } : {}) }
      : cobroAGuardar(cobro, null);
    const guardado = await guardarPedido(
      {
        nombre: nombreAGuardar,
        telefono: telefonoAGuardar,
        direccion: direccion.trim(),
        lat: coord.lat,
        lng: coord.lng,
        notas: campos.notas.trim() || null,
        of,
        ...(aMano ? { telefonoAMano: true as const } : {}),
        ...(nombreAMano ? { nombreAMano: true as const } : {}),
        ...(editando ? paquete.datos() : cobroNuevo),
      },
      fecha,
      pedido?.id,
      // Nuevo desde una etiqueta que no estaba en la guía: un pedido como cualquier otro (spec 049).
      !pedido && deEtiqueta ? { origen: "etiqueta" } : undefined,
    );
    if (!editando && deEtiqueta) {
      await completarPedidoDeEtiqueta(fecha, guardado, deEtiqueta).catch(() => undefined);
      setDeEtiqueta(null);
    }
    // Una OF repetida en el día es casi siempre el mismo paquete dos veces: se avisa y se guarda.
    if (await ofRepetida(guardado.fecha, guardado.of, guardado.id)) {
      avisoFinal = [avisoFinal, "Otro pedido de hoy tiene la misma OF. Verifica que no esté duplicado."].filter(Boolean).join(" ");
    }
    if (editando) await paquete.guardarFotoDe(guardado.id);
    if (!vigente.current) return;
    setPorResolver(null);
    if (editando) {
      onGuardado();
      return;
    }
    // En tanda: el formulario queda limpio para el siguiente.
    setCampos(VACIO);
    setOfTexto("");
    setElegida(null);
    setCobro("no");
    setAviso(avisoFinal);
    onGuardado(avisoFinal);
  }

  /** Lo que falta para poder guardar, o null. Solo la dirección es obligatoria (*). */
  function loQueFalta(): string | null {
    if (!direccionEscrita) return "La dirección es obligatoria.";
    if (ofEscrita && !of) return "La OF admite solo números. Corrígela o déjala vacía.";
    if (lugarEnDuda) return "Elige el lugar de la dirección para guardar.";
    return null;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const falta = loQueFalta();
    if (falta) return setError(falta);
    setError(null);
    setAviso(null);
    setGuardando(true);
    try {
      // Un fijo se guarda igual, pero el conductor tiene que saber que el aviso no le llega.
      const avisoTelefono = telefono.ok ? telefono.aviso : `Teléfono sin validar: ${telefono.motivo}`;
      const deLaLista = elegida && elegida.texto === direccionEscrita ? elegida : null;
      if (deLaLista) return await guardar({ lat: deLaLista.lat, lng: deLaLista.lng }, avisoTelefono);
      // Editando sin tocar la dirección: se conservan las coordenadas (sin gastar una consulta).
      if (editando && pedido.direccion === direccionEscrita && pedido.lat != null && pedido.lng != null) {
        return await guardar({ lat: pedido.lat, lng: pedido.lng }, avisoTelefono);
      }
      const ubicacion = await ubicarDireccion(direccionEscrita);
      if (ubicacion.elegida) {
        return await guardar(
          { lat: ubicacion.elegida.lat, lng: ubicacion.elegida.lng },
          [ubicacion.advertencia, avisoTelefono].filter(Boolean).join(" ") || null,
        );
      }
      const sinUbicar = avisoSinUbicar(ubicacion, paqueteEnMano, yaSinUbicar);
      if (sinUbicar) return await guardar({ lat: null, lng: null }, sinUbicar);
      // Hay dudas: se elige el lugar entre los candidatos antes de guardar (regla 2).
      setPorResolver({ candidatos: ubicacion.candidatos, advertencia: ubicacion.advertencia ?? "No se pudo ubicar la dirección." });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar en el dispositivo.");
    } finally {
      setGuardando(false);
    }
  }

  async function elegirCandidato(s: SugerenciaDireccion) {
    setGuardando(true);
    try {
      setCampos((c) => ({ ...c, direccion: s.direccion }));
      setElegida({ texto: s.direccion, lat: s.lat, lng: s.lng });
      await guardar({ lat: s.lat, lng: s.lng }, telefono.ok ? telefono.aviso : `Teléfono sin validar: ${telefono.motivo}`, s.direccion);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar en el dispositivo.");
    } finally {
      setGuardando(false);
    }
  }

  return {
    editando,
    campos,
    set,
    ofTexto,
    setOfTexto,
    ofEscrita,
    of,
    telefono,
    telefonoEscrito,
    numeroCambiado,
    elegir: (s: SugerenciaDireccion) => setElegida({ texto: s.direccion, lat: s.lat, lng: s.lng }),
    direccionConfirmada,
    puntoPreview,
    lugarEnDuda,
    guardando,
    error,
    aviso,
    porResolver,
    elegirCandidato,
    onSubmit,
    paquete,
    cobro,
    setCobro,
  };
}
