"use client";

// El escáner en vivo al cargar el auto (spec 028): la cámara queda abierta y cada etiqueta se lee
// sola. Aquí viven el estado, el guardado y los sonidos; cada cuadro lo decide sesion-viva.ts.
//   · El código de una etiqueta nueva igual en 2 cuadros (3 si se parece a otro: una mala lectura),
//     o en uno con su OF impresa al lado, abre su caja: la parada y el bulto contado.
//   · La foto del paquete sale apenas la caja es del día (dueño, 2026-12-03: «si sabemos que existe
//     en la ruta ya debería tomarla instantáneamente»), sin esperar a leer todo.
//   · Los cuadros se juntan (votos.ts). Cuando todo queda firme se guarda SOLO lo firme y se avisa
//     con vibración y pitido: los datos bien antes que rápido (dueño, 2026-11-08). Si la etiqueta
//     sale de la cámara o aparece otra, se cierra con lo firme; si su código vuelve, se sigue
//     leyendo hasta quedar completa.
//   · La traba (dueño, 2026-11-25: «la cámara se congelaba a ratos»): con la cámara encendida cada
//     redibujo espera a la GPU 1 a 5 s. Por eso la pantalla del día se quita (`camara-sola`), se
//     redibuja solo lo que cambió a la vista, el día se recarga a lo más cada AVISAR_CAMBIO_MS y
//     la foto sale del cuadro que se está leyendo (APK 1.13.0; con una anterior, en alta).
//   · Lo que hay que decidir (no está en el día, otra dirección; no son ⚠, spec 049) pausa la
//     lectura hasta elegir. La que no está en el día se sigue leyendo, sin pasar a otra caja, y
//     «Agregar como pedido» se lleva lo leído y la foto (dueño, 2026-11-25: «debería escanear
//     todo»). La otra dirección la resuelve use-oferta-etiqueta.ts.
//   · Suena («Marimba», sonidos-escaner.ts): un tic que sube por cada dato firme, el de pedido leído
//     al quedar completa y dos notas que bajan con algo que decidir. Cerrada a medias, no suena.
//   · Ni los cuadros ni la foto salen del teléfono. Diagnóstico «Tiempos» anota solo cifras.

import { useCallback, useEffect, useRef, useState } from "react";
import { anotarTiempo, desde } from "@/lib/comun/cronometro";
import { leerCodigoEtiqueta } from "@/lib/encomiendas/lectura/codigo-barras";
import { GIRO_INICIAL, RELOJ_INICIAL, VISTOS_INICIAL, avanzarReloj, claveEtiqueta as clave, ofEscritaVigente, pasoDelCuadro, siguienteGiro, textoParaGirar, type EstadoGiro, type RelojCamara, type VistosCodigos } from "@/lib/encomiendas/lectura/etiqueta/sesion-viva";
import { datosFirmes, resultadoVotos } from "@/lib/encomiendas/lectura/etiqueta/votos";
import { cajasEnElTexto, codigosConCaja, juntarNumerosPartidos, sinDigitosDudosos, textoDeLaEtiqueta } from "@/lib/encomiendas/lectura/etiqueta/posicion";
import { prepararSonidos, sonarLeida, sonarPausa, sonarTic } from "@/lib/comun/sonidos-escaner";
import { aplicarLecturaEtiqueta, type ResultadoEscaneo } from "@/lib/encomiendas/local/almacen";
import { avisarLectura, girarTextoVivo, type CamaraViva, type CuadroVivo, type ZonaViva } from "@/lib/nativo/escaner-vivo";
import { enfocarSiFalta } from "./enfoque-vivo";
import { etiquetaParaPedido, fotoConTope, guardarEtiquetaLeida, pedirFotoAlAbrir, type EtiquetaParaPedido } from "./guardar-etiqueta-viva";
import { useCamaraViva } from "./use-camara-viva";
import { useCorreccionesVivo } from "./use-correcciones-vivo";
import { useOfertaEtiqueta } from "./use-oferta-etiqueta";
import { anotarHueco, type EnCurso, type EstadoVivo } from "./estado-escaner-vivo";

/** Recargar el día redibuja la pantalla de atrás: a lo más una vez cada esto, y al cerrar. */
const AVISAR_CAMBIO_MS = 1500;

export function useEscanerVivo({
  fecha,
  onCambio,
  pausada = false,
  zonaDelRecuadro,
}: {
  fecha: string;
  onCambio: () => void;
  /** Se está escribiendo la OF: la cámara se apaga mientras el teclado está arriba. */
  pausada?: boolean;
  zonaDelRecuadro?: () => ZonaViva | null; // el recuadro de la cámara, para enfocar ahí (enfoque-vivo.ts)
}) {
  const [estado, setEstado] = useState<EstadoVivo>({ tipo: "prendiendo" });
  /** Lo que pasó con «Usar la dirección de la etiqueta» (spec 033). */
  const [avisoDireccion, setAvisoDireccion] = useState<string | null>(null);
  const enCurso = useRef<EnCurso | null>(null);
  const pausa = useRef(false);
  /** Las etiquetas completas: no se vuelven a leer. Las cerradas a medias no van aquí. */
  const leidas = useRef(new Set<string>());
  /** La OF escrita a mano (código dañado): su texto cuenta si trae esa OF impresa. */
  const ofAMano = useRef<string | null>(null);
  /** Lo que da la cámara: foto (del cuadro o en alta) y texto girado. */
  const captura = useRef(false);
  const fotoDelCuadro = useRef(false);
  const puedeGirar = useRef(false);
  const giro = useRef<EstadoGiro>(GIRO_INICIAL);
  /** El reloj de la cámara (sesion-viva.ts): el tiempo con cuadros llegando, sin las trabas. Y los
   *  códigos vistos que esperan confirmarse antes de abrir su caja (VISTAS_CODIGO_NUEVO). */
  const reloj = useRef<RelojCamara>(RELOJ_INICIAL);
  const ultimoEnfoque = useRef(0);
  const vistos = useRef<VistosCodigos>(VISTOS_INICIAL);
  /** Lo último que se mostró de la etiqueta: si un cuadro no cambia nada a la vista, no
   *  se redibuja (cada redibujo con la cámara encendida puede trabar 1 a 5 s). */
  const ultimoVisto = useRef<{ de: object; clave: string } | null>(null);
  const onCambioActual = useRef(onCambio);
  const cambioPendiente = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Cerrado el escáner, lo que termina de guardarse no suena ni pausa nada. */
  const montado = useRef(true);
  const cerrarRef = useRef<(e: EnCurso, completa: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    onCambioActual.current = onCambio;
  }, [onCambio]);

  /** El día cambió (un bulto, un dato): se recarga agrupado, no en cada lectura. */
  const avisarCambio = useCallback(() => {
    if (cambioPendiente.current) return;
    cambioPendiente.current = setTimeout(() => {
      cambioPendiente.current = null;
      onCambioActual.current();
    }, AVISAR_CAMBIO_MS);
  }, []);

  // Al cerrar el escáner, lo pendiente se recarga al tiro y la etiqueta en curso se cierra con lo
  // firme: ✕ o atrás antes de 1,5 s perdían el nombre y el teléfono ya firmes (revisión 2026-12-01).
  useEffect(
    () => () => {
      montado.current = false;
      const e = enCurso.current;
      anotarHueco(e);
      if (e?.r && !e.leida && !e.aMedias) void cerrarRef.current(e, false).then(() => onCambioActual.current());
      if (!cambioPendiente.current) return;
      clearTimeout(cambioPendiente.current);
      cambioPendiente.current = null;
      onCambioActual.current();
    },
    [],
  );

  /** Otro estado que no es la etiqueta (algo que decidir, buscando): la próxima etiqueta se redibuja. */
  const ver = useCallback((e: EstadoVivo) => {
    ultimoVisto.current = null;
    setEstado(e);
  }, []);

  const mostrar = useCallback((e: EnCurso) => {
    // Con algo que decidir («otra dirección») la tarjeta de la decisión no se tapa: antes ✎ o
    // «−1 bulto» la reemplazaban, la pausa seguía y la cámara quedaba sin leer nada. Al
    // seguir se muestra lo guardado. La que no está en el día se sigue leyendo y mostrando.
    if (pausa.current && !e.fuera) return;
    const votos = e.votos ? resultadoVotos(e.votos) : null;
    // Un tic por cada dato que quedó firme desde el cuadro anterior; si quedan dos
    // a la vez, suenan seguidos y siempre subiendo.
    if (votos && !e.leida) {
      const firmes = datosFirmes(votos);
      for (let i = e.tics; i < firmes; i++) setTimeout(() => sonarTic(i), (i - e.tics) * 90);
      e.tics = Math.max(e.tics, firmes);
    }
    if (!e.r && !e.fuera) return;
    // Cerrada a medias se ve cerrada («Solo el código» o lo firme), como antes.
    const cerrada = e.leida || Boolean(e.aMedias);
    const l = votos?.lectura;
    const visto = JSON.stringify([cerrada, e.conDato, e.escrita, e.telefonoAMano, e.nombreAMano, l?.destinatario, l?.telefono, l?.direccion, l?.porPagar, l?.montoPorPagar, l?.dudosos]);
    const de = e.r ?? e;
    if (ultimoVisto.current?.de === de && ultimoVisto.current.clave === visto) return;
    ultimoVisto.current = { de, clave: visto };
    if (!e.r) setEstado({ tipo: "noEsta", of: e.codigo.of, votos, leida: e.leida });
    // Lo corregido a mano también se ve cuando el pedido vuelve en otra lectura (el bulto 2, desde la parada).
    else setEstado({ tipo: "etiqueta", r: e.r, votos, leida: cerrada, conDato: Boolean(e.conDato), escrita: Boolean(e.escrita), telefonoAMano: Boolean(e.telefonoAMano || e.r.pedido.telefonoAMano), nombreAMano: Boolean(e.nombreAMano || e.r.pedido.nombreAMano) });
  }, []);

  /** La foto del paquete apenas la caja es del día (guardar-etiqueta-viva.ts). */
  const pedirFoto = useCallback((e: EnCurso) => pedirFotoAlAbrir(e, captura.current && fotoDelCuadro.current, avisarCambio), [avisarCambio]);

  /** La etiqueta se cierra: guarda lo firme. Completa (todo firme), además la foto si falta, la
   *  vibración y el sonido de pedido leído; a medias, se sigue leyendo si vuelve. */
  const cerrar = useCallback(
    async (e: EnCurso, completa: boolean) => {
      // Fuera del día no hay pedido donde guardar a medias.
      if (e.leida || e.aMedias || !(e.r || (e.fuera && completa))) return;
      if (completa) e.leida = true;
      else e.aMedias = true;
      const fin = completa ? desde("vivo.cierre") : null;
      if (completa) {
        anotarTiempo("vivo.leer", Date.now() - e.inicio);
        void avisarLectura();
        sonarLeida();
      }
      // Lo que sonó es lo que se guarda: mientras llega la foto los cuadros siguen votando, y un
      // empate de último momento borraba un dato que ya había quedado firme.
      const votos = e.votos;
      // La foto de al abrir termina antes (dos a la vez se pisan en la cámara); si quedó guardada, no
      // se saca otra: la del cuadro no vota (con una APK anterior a la 1.13.0, la de alta sí).
      await e.fotoAlAbrir;
      const conFoto = fotoDelCuadro.current && Boolean(e.r?.pedido.fotoId);
      const foto = completa && captura.current && !conFoto ? await fotoConTope() : null;
      if (!e.r) {
        // Lo leído y la foto esperan a «Agregar como pedido».
        e.foto = foto;
        fin?.();
        if (enCurso.current === e) mostrar(e);
        return;
      }
      const anterior = e.guardado;
      const r0 = e.r;
      const guardado = (async () => {
        await anterior;
        return guardarEtiquetaLeida(fecha, { codigo: e.codigo, votos, r: e.r ?? r0 }, foto, fotoDelCuadro.current, e.telefonoAMano, e.nombreAMano);
      })();
      e.guardado = guardado;
      const { r, resultado, conDato } = await guardado;
      e.conDato = conDato;
      fin?.();
      if (completa) leidas.current.add(clave(e.codigo));
      avisarCambio();
      if (!montado.current) return;
      // Antes de la oferta: al elegir, la tarjeta vuelve con lo guardado y no con lo de antes.
      e.r = r;
      // La otra dirección se decide ahí mismo, también si ya se pasó a otra caja (antes se
      // perdía: el pedido quedaba sin decidir). Con otra decisión a la vista, no se tapa.
      const distinta = r.direccionDistinta;
      if (distinta && !pausa.current) {
        pausa.current = true;
        sonarPausa();
        ver({ tipo: "otraDireccion", r, direccion: distinta, votos: resultado });
        return;
      }
      if (enCurso.current === e) mostrar(e);
    },
    [fecha, avisarCambio, mostrar, ver],
  );
  useEffect(() => {
    cerrarRef.current = cerrar;
  }, [cerrar]);

  /** Una etiqueta nueva en cámara: se cuenta el bulto y se busca su parada. */
  const abrir = useCallback(
    async (e: EnCurso) => {
      let r: ResultadoEscaneo | null = null;
      try {
        r = await aplicarLecturaEtiqueta(fecha, { ...e.codigo, escaneo: true });
      } catch {
        // Un error de la base no es «no está en los pedidos de hoy» (ofrecía «Agregar como
        // pedido» y duplicaba el pedido): se suelta y el cuadro siguiente con su código lo
        // vuelve a intentar.
        if (enCurso.current === e) enCurso.current = null;
        return;
      }
      if (enCurso.current !== e) return;
      // Ya se siguió de largo con esta caja fuera del día: no vuelve a pausar (escrita a mano, sí).
      if (!r && !e.escrita && leidas.current.has(clave(e.codigo))) {
        e.leida = true;
        return;
      }
      if (!r) {
        e.fuera = true;
        pausa.current = true;
        sonarPausa();
        mostrar(e);
        return;
      }
      avisarCambio();
      setAvisoDireccion(null);
      e.r = r;
      e.leida = leidas.current.has(clave(e.codigo));
      mostrar(e);
      pedirFoto(e);
    },
    [fecha, avisarCambio, mostrar, pedirFoto],
  );

  const alCuadro = useCallback(
    (c: CuadroVivo) => {
      const real = Date.now();
      const actual = enCurso.current;
      // Con algo que decidir no se pasa a otra caja; la que no está en el día se sigue leyendo.
      const soloEsta = pausa.current && Boolean(actual?.fuera);
      if (pausa.current && !soloEsta) {
        // La pausa no cuenta en el reloj de la cámara.
        reloj.current = { ...reloj.current, real: 0 };
        return;
      }
      if (actual && reloj.current.real && actual.mayorHueco >= 0) {
        actual.mayorHueco = Math.max(actual.mayorHueco, real - reloj.current.real);
      }
      reloj.current = avanzarReloj(reloj.current, real);
      ultimoEnfoque.current = enfocarSiFalta(enCurso.current, real, ultimoEnfoque.current, zonaDelRecuadro);
      const ahora = reloj.current.camara;
      // El texto en el orden en que se lee la etiqueta (dos columnas: una y después la otra) y, con
      // la caja de cada código (APK 1.17.0), solo el de su etiqueta (posicion.ts).
      // Un celular con un dígito dudoso (un brillo) no vota en este cuadro (posicion.ts).
      // Un celular partido en dos renglones lado a lado se junta antes (posicion.ts).
      const renglones = sinDigitosDudosos(juntarNumerosPartidos(c.renglones));
      const texto = textoDeLaEtiqueta(renglones);
      const conCajas = codigosConCaja(cajasEnElTexto(c.cajasCodigos, c.giroTexto, c.ancho, c.alto, renglones));
      const textoDe = conCajas.length
        ? (codigo: { of: string; bulto: number | null }) => {
            const propio = conCajas.find((x) => x.codigo.of === codigo.of && x.codigo.bulto === codigo.bulto);
            if (!propio) return null;
            return textoDeLaEtiqueta(renglones, { codigo: propio.caja, otros: conCajas.filter((x) => x !== propio).map((x) => x.caja) });
          }
        : undefined;
      const { paso, conCodigo, vistos: v, pendiente } = pasoDelCuadro(actual, { codigos: c.codigos, texto, textoDe }, ahora, ofEscritaVigente(actual, ofAMano.current), leidas.current, vistos.current);
      vistos.current = v;
      if (puedeGirar.current) {
        const siguiente = siguienteGiro(giro.current, conCodigo, textoParaGirar(paso, actual, texto, textoDe, pendiente));
        if (siguiente.giro !== giro.current.giro) girarTextoVivo(siguiente.giro);
        giro.current = siguiente;
      }
      if (soloEsta && paso.tipo !== "sumar") return;
      if (paso.tipo === "salio" && actual) {
        void cerrar(actual, false);
      } else if (paso.tipo === "nueva") {
        if (actual && !actual.leida) void cerrar(actual, false);
        anotarHueco(actual);
        const nueva: EnCurso = { codigo: paso.codigo, votos: paso.votos, r: null, inicio: real, ultimoCodigo: ahora, leida: false, tics: 0, mayorHueco: 0 };
        enCurso.current = nueva;
        void abrir(nueva);
      } else if (paso.tipo === "sumar" && actual) {
        actual.votos = paso.votos;
        // Con su código, o de cerca con su texto anclado a ella (sesion-viva.ts, de-cerca.ts).
        if (paso.conCodigo || paso.ancla) {
          actual.ultimoCodigo = ahora;
          // Volvió la cerrada a medias: se sigue leyendo hasta quedar completa.
          actual.aMedias = false;
        }
        if (actual.leida) return;
        mostrar(actual);
        // La foto de al abrir no era de esta etiqueta (su código no salió en ese cuadro): otra vez.
        if (paso.conCodigo) pedirFoto(actual);
        if ((actual.r || actual.fuera) && paso.listo) void cerrar(actual, true);
      }
    },
    [abrir, cerrar, mostrar, pedirFoto, zonaDelRecuadro],
  );

  const { camara, enVivo, linterna, alternarLinterna, sinCamara } = useCamaraViva({
    pausada,
    alCuadro,
    alEmpezar: useCallback(() => {
      prepararSonidos();
      reloj.current = { ...reloj.current, real: 0 };
      // Una cámara nueva lee el texto derecho y cuenta los códigos de cero (sin las vistas de antes
      // de la pausa: con el reloj detenido se sumaban a las de después; revisión 2026-12-03).
      giro.current = GIRO_INICIAL;
      vistos.current = VISTOS_INICIAL;
    }, []),
    alPrender: useCallback((c: CamaraViva) => {
      captura.current = c.captura;
      fotoDelCuadro.current = c.fotoDelCuadro;
      puedeGirar.current = c.giro;
      // Al volver de escribir la OF se ve su parada: no se tapa.
      setEstado((e) => (e.tipo === "prendiendo" ? { tipo: "buscando" } : e));
    }, []),
    // Como alPrender: si la cámara no vuelve después de escribir una OF, su parada (o «Agregar como
    // pedido») sigue a la vista; el aviso de sin cámara va igual abajo (revisión 2026-12-02).
    alFallar: useCallback((motivo: string) => {
      ultimoVisto.current = null;
      setEstado((e) => (e.tipo === "prendiendo" || e.tipo === "buscando" ? { tipo: "sinCamara", motivo } : e));
    }, []),
  });

  /** Después de decidir: la lectura sigue. */
  const seguir = useCallback(() => {
    pausa.current = false;
    const e = enCurso.current;
    // «Seguir escaneando» sin agregarla: mientras siga en la cámara, no se vuelve a mostrar, y
    // queda como terminada para que no le quite el turno a la caja siguiente (sesion-viva.ts).
    if (e?.fuera) {
      e.fuera = false;
      e.leida = true;
      // Con otra caja leída y esta todavía a la vista, volvía a abrirse y a pausar (revisión 2026-12-02).
      leidas.current.add(clave(e.codigo));
    }
    if (e?.r) mostrar(e);
    else ver({ tipo: "buscando" });
  }, [mostrar, ver]);

  /** «Agregar como pedido»: lo leído de la etiqueta fuera del día y su foto. Sin quedar
   *  completa, la foto se saca ahora: la etiqueta sigue en la cámara. */
  const paraPedido = useCallback(async (): Promise<EtiquetaParaPedido | null> => {
    const e = enCurso.current;
    if (!e?.fuera) return null;
    const foto = e.foto ?? (captura.current ? await fotoConTope() : null);
    return etiquetaParaPedido(e.codigo, e.votos, foto);
  }, []);

  // La etiqueta con otra dirección: «Usar…» o «Mantener…», un toque a la vez (spec 049).
  const oferta = useOfertaEtiqueta({ avisarCambio, seguir, alAvisar: setAvisoDireccion });

  // ✎ del teléfono y del nombre, y «−1 bulto», sobre la etiqueta en curso si es la de ese pedido.
  const cambiarEnCurso = useCallback(
    (pedidoId: string, cambio: (e: EnCurso) => void) => {
      const e = enCurso.current;
      if (e?.r?.pedido.id !== pedidoId) return false;
      cambio(e);
      mostrar(e);
      return true;
    },
    [mostrar],
  );
  const { corregirDato, quitarUno } = useCorreccionesVivo({ fecha, cambiarEnCurso, setEstado, avisarCambio });

  /** El código dañado: se escribe la OF (o el código) y sigue como si se leyera. */
  const escribir = useCallback(
    (texto: string) => {
      const codigo = leerCodigoEtiqueta(texto);
      if (!codigo) return false;
      ofAMano.current = codigo.bulto == null ? codigo.of : null;
      pausa.current = false;
      // La que se estaba leyendo se cierra con lo firme, como al pasar a otra caja.
      const anterior = enCurso.current;
      if (anterior && !anterior.leida) void cerrar(anterior, false);
      anotarHueco(anterior);
      // Su «código» se vio ahora (reloj de la cámara): con 0, el primer cuadro la daba por salida.
      const nueva: EnCurso = { codigo, votos: null, r: null, inicio: Date.now(), ultimoCodigo: reloj.current.camara, leida: false, tics: 0, escrita: true, mayorHueco: 0 };
      enCurso.current = nueva;
      void abrir(nueva);
      return true;
    },
    [abrir, cerrar],
  );

  return { estado, camara, enVivo, sinCamara, linterna, alternarLinterna, seguir, oferta, avisoDireccion, quitarUno, escribir, paraPedido, corregirDato };
}
