"use client";

// Cargar el día desde la guía de despacho (spec 005, US1): fotos de la guía → revisar las líneas →
// crear los pedidos → ubicar sus direcciones. Con foto, en la APK el texto se lee en el teléfono
// (gratis) y, si no alcanza, con la IA (lectura-cliente); sin foto, se pega el texto de Google Lens.
//
// Spec 033: cerrar (✕ o atrás) con algo leído pregunta antes; el barrido se descarta con la ✕ y se
// suma con «Terminar»; pegar otro texto suma líneas; la carga se puede cortar y deshacer
// (use-cargar-lineas.ts). Los tres pasos (dueño, 2026-11-13): pasos-guia.tsx, visor-guia.tsx (1),
// revision-guia.tsx (2) y fin-guia.tsx (3).

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/comun/utils";
import { leerGuia } from "@/lib/encomiendas/lectura/guia";
import { lineasParaCrear } from "@/lib/encomiendas/lectura/telefono-linea";
import type { FuenteLectura } from "@/lib/encomiendas/local/lectura-cliente";
import { esApp } from "@/lib/nativo/entorno";
import { useFotosGuia } from "./fotos-guia";
import { VisorGuia, type ModoGuia } from "./visor-guia";
import { PieFotos, SelectorModo } from "./pie-fotos";
import { TITULO_HOJA } from "./superficies";
import { PegarGuia } from "./pegar-guia";
import { CabeceraGuia, PasosGuia, tituloPaso } from "./pasos-guia";
import { VentanaHoja } from "./ventana-hoja";
import { RevisionGuia } from "./revision-guia";
import { lineaMala, lineaPorConfirmar } from "./lineas-guia";
import { VistaFinGuia } from "./fin-guia";
import { PieGuia, type PasoGuia, type PreguntaGuia } from "./pie-guia";
import { useLineasGuia } from "../_hooks/use-lineas-guia";
import { usePantallaEncendida } from "../_hooks/use-pantalla-encendida";
import { useBarridoDeGuia } from "../_hooks/use-barrido-de-guia";
import { useVisorVivo } from "../_hooks/use-visor-vivo";
import { useZonaLibre } from "../_hooks/use-zona-libre";
import { useCargarLineas } from "../_hooks/use-cargar-lineas";
import { useAtrasPropio } from "../_hooks/use-atras-propio";
import { trasElTeclado } from "../_hooks/use-camara-viva";
import { useBorradorGuia } from "../_hooks/use-borrador-guia";
import { useLeerFotos } from "../_hooks/use-leer-fotos";

export function CargarGuia({
  fecha,
  lecturaIA,
  onOcupado,
  onCerrar,
  onCreados,
  onAyuda,
  onCorregir,
  armar,
  reanudar = false,
}: {
  fecha: string;
  /** La IA está encendida: lee la foto si el teléfono no pudo. */
  lecturaIA: boolean;
  /** Avisa mientras se ubican las direcciones (no se puede cerrar). */
  onOcupado?: (ocupado: boolean) => void;
  onCerrar: () => void;
  /** Se crearon pedidos: la pantalla los vuelve a leer. */
  onCreados: () => void;
  /** Abre la ayuda (cómo sacar las fotos, Google Lens). */
  onAyuda: () => void;
  /** «Corregir» un pedido no ubicado del resumen: abre su formulario. */
  onCorregir: (pedidoId: string) => void;
  /** Armar la ruta de una (GenerarRutaLocal): con ⚠ sin resolver, pregunta antes. */
  armar: () => React.ReactNode;
  /** Se abre en «Listo» con los lugares que quedaron por resolver (spec 050): la app se
   *  cerró a medias, o quedaron de antes. */
  reanudar?: boolean;
}) {
  // Foto: en la APK siempre (lee el teléfono); en el navegador, solo con IA.
  const conFoto = lecturaIA || esApp();
  const [paso, setPaso] = useState<PasoGuia>(conFoto ? "fotos" : "pegar");
  const [texto, setTexto] = useState("");
  const [modo, setModo] = useState<ModoGuia>("foto");
  const guia = useLineasGuia();
  const { lineas, avisos, folio } = guia;
  const [error, setError] = useState<string | null>(null);
  /** Quién leyó las fotos de esta carga (null = texto pegado). */
  const [fuente, setFuente] = useState<FuenteLectura | null>(null);
  const [pregunta, setPregunta] = useState<PreguntaGuia | null>(null);
  const entradaFoto = useRef<HTMLInputElement>(null);
  const entradaFotos = useRef<HTMLInputElement>(null);
  /** Fotos juntadas y todavía sin leer (ver fotos-guia.tsx). */
  const bandeja = useFotosGuia();
  const { fotos } = bandeja;
  /** Las fotos juntadas, TODAS en una sola consulta a la IA (terreno 2026-10-27), con su avance
   *  y «Cancelar lectura» (spec 050). Al final se compara con el MONTO NETO (spec 017, E11). */
  const lectura = useLeerFotos({
    lecturaIA,
    onError: setError,
    onLeida: (r) => {
      sumar(r.guia.lineas, r.guia.folio, r.guia.totalDeclarado);
      setFuente((antes) => (antes === "ia" || r.fuente === "ia" ? "ia" : r.fuente));
      bandeja.vaciar();
      setVerFotos(false); // Leídas, vuelve el visor: con la grilla a la vista el disparador no hacía nada.
    },
  });
  const { leyendo } = lectura;
  /** La grilla de las fotos juntadas, en vez del visor (V2G11, spec 050). */
  const [verFotos, setVerFotos] = useState(false);
  // El hueco del recuadro (la cámara en vivo, spec 034) y, con el barrido, lo que lo tapa
  // arriba y abajo: entre medio van las flechas a lo que falta (spec 036).
  const recuadro = useRef<HTMLDivElement>(null);
  const panelArriba = useRef<HTMLDivElement>(null);
  const panelAbajo = useRef<HTMLDivElement>(null);
  const zonaLibre = useZonaLibre(recuadro, panelArriba, panelAbajo);
  // El barrido de la nómina: una sola lectura por guía, guardada con el borrador (spec 034).
  const guardarYa = useRef<ReturnType<typeof useBorradorGuia>["guardarYa"]>(() => undefined);
  const barridoGuia = useBarridoDeGuia({
    alSumar: (nuevas, total, porConfirmar, orden) => (sumar(nuevas, null, total, porConfirmar, orden), setFuente((antes) => (antes === "ia" ? "ia" : "texto"))),
    alSobrar: guia.quitarOfs,
    alDudar: guia.volverAConfirmar,
    alVacio: () => setError("No se leyó ninguna OF de la nómina."),
    guardarYa: (b) => guardarYa.current(b),
    zona: zonaLibre,
  });
  const { barrer, onBarrer } = barridoGuia;
  const carga = useCargarLineas({ fecha, lecturaIA, onCreados, revisando: paso === "revisar" ? lineas : null, reanudar });
  const { fin } = carga;
  // La cámara en vivo del recuadro (spec 034): solo en el paso de las fotos y nunca a la
  // vez que el barrido, que usa la misma cámara.
  const visor = useVisorVivo(paso === "fotos" && !fin && !leyendo && !barrer.activo);
  const barrerNomina = onBarrer ? () => void visor.detener().then(onBarrer) : undefined;
  const borrador = useBorradorGuia({
    fecha,
    estado: { paso, lineas, avisos, folio, total: guia.total, texto, fuente },
    barrido: barridoGuia.guardado,
    creando: fin != null && !reanudar, // Reabierta en «Listo», el borrador de otra guía no se borra.
    onRecuperado: (b) => (
      guia.restaurar(b), barridoGuia.restaurar(b.barrido), setTexto(b.texto), setFuente(b.fuente), setPaso(b.paso === "fotos" && !conFoto ? "pegar" : b.paso)
    ),
  });
  useEffect(() => void (guardarYa.current = borrador.guardarYa));
  const malas = useMemo(() => lineas.filter(lineaMala).length, [lineas]);
  // La OF dudosa del barrido y el destino sin número (spec 050) se confirman antes de crear.
  const porConfirmar = useMemo(() => lineas.filter(lineaPorConfirmar).length, [lineas]);
  /** Cuántos pedidos trae el texto pegado (V2G6, «6 pedidos detectados»). */
  const enTexto = useMemo(() => (paso === "pegar" && texto.trim() ? leerGuia(texto).lineas.length : 0), [paso, texto]);
  const ocupado = fin?.tipo === "ubicando" || fin?.tipo === "corrigiendo";
  // Ubicando 80 direcciones pasa el apagado de pantalla, y con ella apagada Android frena la carga.
  usePantallaEncendida(ocupado || leyendo);
  // Spec 050 (dueño, 2026-11-30): Cargar guía resuelve todos los ⚠ de lugar. Mientras quede
  // uno no se sale de «Listo»: ni la X, ni atrás, ni «Optimizar ruta».
  const [pendientesFin, setPendientesFin] = useState(0);
  const bloqueado = fin?.tipo === "listo" && pendientesFin > 0;
  // Bloqueada, la ✕ (y atrás) pregunta si deshacer la carga: el botón «Deshacer carga» salió
  // para ganar espacio (dueño, 2026-12-02). Sin pedidos de esta carga (se reabrió en «Listo»),
  // no hay qué deshacer y sigue sin cerrarse.
  const creados = fin?.tipo === "listo" ? fin.ids.length : 0;
  // Resuelta la última, la pregunta de deshacer ya no corresponde (revisión 2026-12-02).
  const preguntaVista = pregunta === "deshacer" && !bloqueado ? null : pregunta;
  useEffect(() => {
    onOcupado?.(ocupado);
    return () => onOcupado?.(false);
  }, [ocupado, onOcupado]);

  /** Lo leído que se perdería al cerrar: líneas sin crear, fotos sin leer o texto pegado. */
  const sinGuardar = fin ? 0 : lineas.length;
  // El texto pegado cuenta en cualquier paso: con «Volver» queda guardado detrás de las fotos (leer
  // lo vacía), y cerrar sin preguntar lo perdía (revisión 2026-12-03).
  const hayAlgo = sinGuardar > 0 || fotos.length > 0 || (texto.trim() !== "" && !fin);
  const leidoEnBarrido = (barrer.vista?.firmes ?? 0) + (barrer.vista?.porConfirmar ?? 0) + (barrer.vista?.aMedias ?? 0);

  function pedirCerrar() {
    if (ocupado) return;
    if (bloqueado) return creados > 0 ? setPregunta("deshacer") : undefined;
    if (barrer.activo) return cerrarBarrido(); // la ✕ con el barrido andando lo descarta, como «atrás»
    if (hayAlgo) setPregunta("cerrar");
    else onCerrar();
  }
  function cerrarBarrido() {
    if (leidoEnBarrido > 0) setPregunta("barrido");
    else void barrer.descartar();
  }
  /** «Terminar»: con encargos a medias pregunta antes; después, lo de siempre. */
  function terminarBarrido(igual = false) {
    if (!igual && (barrer.vista?.aMedias ?? 0) > 0) return setPregunta("medias");
    setPregunta(null);
    void barrer.terminar();
  }
  // Atrás de Android: el barrido, la pregunta a la vista o cerrar (spec 033).
  useAtrasPropio(true, () => {
    if (barrer.activo) return pregunta ? setPregunta(null) : cerrarBarrido();
    if (pregunta) return setPregunta(null);
    // Del texto pegado, atrás vuelve a las fotos, como «Volver».
    if (paso === "pegar" && conFoto && !fin) return volverAFotos();
    pedirCerrar();
  });
  // De «Pega el texto» a las fotos: el visor prende recién con el teclado abajo (los dos a la vez traban).
  const volverAFotos = () => trasElTeclado(() => setPaso((p) => (p === "pegar" ? "fotos" : p)));

  /** Suma lo leído y pasa a revisar las líneas. */
  function sumar(...args: Parameters<typeof guia.sumar>) {
    guia.sumar(...args);
    setError(null); // un «Sin señal» de antes no sigue a la vista en la revisión
    setPaso("revisar");
  }

  /** El texto pegado se suma a lo leído antes (fotos o barrido), como una foto más. */
  function leer() {
    const leida = leerGuia(texto);
    setTexto(""); // ya leído: «Pegar texto» vuelve vacío para pegar la otra parte
    sumar(leida.lineas, leida.folio, leida.totalDeclarado);
  }

  /** El botón redondo: la foto de lo que se ve en el recuadro o, sin la cámara en vivo,
   *  la cámara del teléfono. */
  async function sacarFoto() {
    if (!visor.vivo) return entradaFoto.current?.click();
    const foto = await visor.sacar(recuadro.current);
    if (foto) agregarFotos([foto]);
  }

  /** Suma fotos a las juntadas, sin leerlas: se leen juntas con «Leer direcciones». */
  function agregarFotos(archivos: File[]) {
    if (entradaFoto.current) entradaFoto.current.value = "";
    if (entradaFotos.current) entradaFotos.current.value = "";
    if (archivos.length > 0) setError(bandeja.agregar(archivos));
  }

  function leerFotos() {
    void lectura.leer(fotos.map((f) => f.archivo));
  }

  async function crear() {
    setError(null);
    guia.olvidarQuitada();
    barridoGuia.olvidar(); // lo leído pasa a ser pedidos: otra guía parte de cero
    // El teléfono anotado pasa al pedido (+569); a los buscadores y a la IA va
    // solo la dirección (dueño, 2026-11-13).
    const falla = await carga.crear(lineasParaCrear(lineas), {
      folio,
      origen: fuente === "ia" ? "guia_ia" : fuente === "texto" ? "guia_foto" : "guia_pegada",
    });
    if (falla) setError(falla);
  }

  async function deshacerCarga() {
    setPregunta(null);
    try {
      setError(await carga.deshacer());
    } catch {
      setError("No se pudo deshacer la carga. Vuelve a intentarlo.");
    }
    setPaso("revisar");
  }

  if (typeof document === "undefined") return null;

  const errorVisible = error ?? barrer.error;

  return createPortal(
    <VentanaHoja
      etiqueta="Cargar guía"
      // El fondo se quita solo cuando el recuadro muestra la cámara (spec 034).
      transparente={visor.vivo || barrer.activo}
      // Escaneando la nómina, la ventana usa toda la altura: el recuadro de la cámara no pierde
      // los 68 px de mapa (dueño, 2026-12-01, terreno).
      completa={barrer.activo}
      cabecera={<CabeceraGuia onAyuda={onAyuda} onCerrar={pedirCerrar} ocupado={ocupado || (bloqueado && creados === 0)} />}
      pasos={
        // Tocar el paso vuelve a él: a sumar fotos o texto, o a revisar lo leído.
        <PasosGuia
          actual={fin ? 3 : paso === "revisar" ? 2 : 1}
          puede={{ 1: !fin && !leyendo, 2: !fin && !leyendo && !barrer.activo && lineas.length > 0 }}
          onIr={(n) => setPaso(n === 2 ? "revisar" : conFoto ? "fotos" : "pegar")}
        />
      }
      pie={
        <PieGuia
          fin={fin}
          paso={paso}
          pregunta={preguntaVista}
          leyendo={leyendo}
          hayTexto={texto.trim() !== ""}
          enTexto={enTexto}
          lineas={lineas.length}
          malas={malas}
          porConfirmar={porConfirmar}
          fotos={fotos.length}
          aMedias={barrer.vista?.aMedias ?? 0}
          pieFotos={
            <PieFotos
              fotos={fotos}
              verFotos={verFotos}
              onVerFotos={() => setVerFotos((v) => !v)}
              leyendo={leyendo}
              lleno={bandeja.lleno}
              modo={modo}
              barriendo={barrer.activo}
              onTerminar={() => terminarBarrido()}
              onDescartar={cerrarBarrido}
              onCamara={() => void sacarFoto()}
              onGaleria={() => entradaFotos.current?.click()}
              onLeer={() => void leerFotos()}
              onBarrer={barrerNomina}
              onPegar={() => setPaso("pegar")}
            />
          }
          onLeer={leer}
          onVolver={conFoto ? volverAFotos : undefined}
          onLeerFotos={() => void leerFotos()}
          onCancelarLectura={lectura.cancelar}
          onCrear={() => void crear()}
          armar={armar}
          onDescartar={() => void borrador.descartar().then(onCerrar)}
          onDeshacer={() => void deshacerCarga()}
          onDescartarBarrido={() => (setPregunta(null), void barrer.descartar())}
          onTerminarBarrido={() => terminarBarrido(true)}
          onSeguir={() => setPregunta(null)}
          pendientes={pendientesFin}
          onDejar={carga.dejar}
        />
      }
    >
        <input
          ref={entradaFoto}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => agregarFotos([...(e.target.files ?? [])])}
        />
        {/* Las fotos ya sacadas, de la galería: se eligen las 3 de una vez. */}
        <input
          ref={entradaFotos}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => agregarFotos([...(e.target.files ?? [])])}
        />
        {errorVisible && !fin ? <p className="relative z-[1] rounded-xl bg-danger-bg px-3 py-2 text-sm font-medium text-danger">{errorVisible}</p> : null}

        {/* El título del paso (spec 050), el selector y el error, en una capa por encima: la sombra
            alrededor del hueco de la cámara (visor-guia.tsx) los tapaba (V2430, 2026-12-03). */}
        {!fin && paso !== "revisar" ? (
          <h2 className={cn(TITULO_HOJA, "relative z-[1]")}>{tituloPaso(paso, { leyendo, nomina: barrer.activo || modo === "nomina" })}</h2>
        ) : null}
        {/* Escaneando la nómina no se cambia de modo: sin el selector, más cámara (dueño, 2026-12-03). */}
        {!fin && paso === "fotos" && !barrer.activo ? <SelectorModo modo={modo} onModo={setModo} apagado={leyendo} /> : null}
        {!fin && paso === "fotos" ? (
          <VisorGuia
            fotos={fotos}
            leyendo={leyendo}
            avance={lectura.avance}
            lleno={bandeja.lleno}
            // La grilla de fotos (V2G11, V2G12): al tocar «Fotos N», al llegar a 6 y al preguntar.
            grilla={!leyendo && (verFotos || bandeja.lleno || pregunta === "cerrar")}
            onQuitar={bandeja.quitar}
            onAgregar={() => (setVerFotos(false), setPregunta(null))}
            nomina={modo === "nomina"}
            sinBarrido={onBarrer == null}
            recuadro={recuadro}
            paneles={{ arriba: panelArriba, abajo: panelAbajo }}
            vivo={visor.vivo ? visor : undefined}
            barrido={barrer.activo ? barrer : undefined}
            onCamara={modo === "nomina" ? (barrerNomina ?? (() => undefined)) : () => void sacarFoto()}
          />
        ) : null}

        {!fin && paso === "pegar" ? <PegarGuia texto={texto} enTexto={enTexto} onTexto={setTexto} /> : null}

        {!fin && paso === "revisar" ? (
          <RevisionGuia
            lineas={lineas}
            avisos={avisos}
            onCambiar={guia.cambiar}
            onQuitar={guia.quitar}
            onAgregar={guia.agregar}
            arriba={
              guia.hayQuitada ? (
                <p className="flex items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-sm shadow-soft">
                  <span className="min-w-0 truncate text-muted">Línea quitada</span>
                  <button type="button" onClick={guia.deshacerQuitar} className="shrink-0 font-semibold text-brand">
                    Deshacer
                  </button>
                </p>
              ) : null
            }
          />
        ) : null}

        {fin ? (
          <>
            <VistaFinGuia
              paso={fin}
              fecha={fecha}
              lecturaIA={lecturaIA}
              onAplicada={onCreados}
              onCorregir={onCorregir}
              onPendientes={setPendientesFin}
            />
            {error ? <p className="text-center text-sm text-danger">{error}</p> : null}
          </>
        ) : null}
    </VentanaHoja>,
    document.body,
  );
}
