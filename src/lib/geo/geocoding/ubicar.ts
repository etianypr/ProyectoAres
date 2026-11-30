// Una dirección ya escrita → dónde queda, sin elegir sola cuando hay dudas.

import { distanciaMetros, type Coordenada } from "@/lib/geo/coordenada";
import { aprenderCalle, conCalleAprendida } from "./aprendidas";
import { corregirConCatalogo } from "./calles";
import { comoPlusCode } from "./codigo";
import { ubicarEnLugares } from "./calle-repetida";
import { dosCallesDe, esquinasDe } from "./esquinas";
import { aplicarPuertas, combinarSugerencias, completarNumeroEnCalles } from "./completar-numero";
import {
  calleDeLaConsulta,
  coincidenciaCalle,
  compararCoincidencias,
  normalizar,
  normalizarConsulta,
  type Coincidencia,
} from "./consulta";
import { preguntarAGoogle } from "./google";
import { lugaresDeCalle } from "./lugares";
import { preguntarANominatim } from "./nominatim";
import { calleYNumero, otraCalleConElNumero, separarReferencias, type Referencias } from "./referencias";
import { decidirDosCalles } from "./dos-calles";
import type { SugerenciaDireccion, TipoUbicacion } from "./tipos";

// Dos coincidencias más separadas que esto son lugares DISTINTOS, no dos formas
// de escribir el mismo. Trescientos metros es más de una cuadra de Arica: por
// debajo de eso, elegir cualquiera deja al conductor en la puerta o en la de al
// lado; por encima, lo manda a otro barrio.
const METROS_AMBIGUEDAD = 300;

// Una dirección sirve si la calle existe y tiene el número (dueño, 2026-11-27, spec 049: «me da lo
// mismo si es larga o estrecha»). Sin número es ⚠ solo la calle, aunque la calle sea corta: ya no
// hay «calle corta» ni «aproximada».

/** ¿Hay dos puntos de la lista a más de una cuadra entre sí? */
function separados(puntos: SugerenciaDireccion[]): boolean {
  return puntos.some((a, i) => puntos.slice(i + 1).some((b) => distanciaMetros(a, b) > METROS_AMBIGUEDAD));
}

export type ResultadoUbicacion = {
  tipo: TipoUbicacion;
  /** Todas las coincidencias, la mejor primero. El conductor elige de acá cuando
   *  hay ambigüedad. */
  candidatos: SugerenciaDireccion[];
  /** La única que la aplicación se permite usar SIN preguntar. null cuando hay
   *  que preguntar, y ese null es la mitad del valor de esta función. */
  elegida: SugerenciaDireccion | null;
  /** Mostrable tal cual, o null si no hay nada que advertir. */
  advertencia: string | null;
  /** No se encontró porque ningún buscador contestó (sin señal), no porque no
   *  exista: quien ubica una guía entera para ahí (spec 033). */
  sinRespuesta?: boolean;
};

/** Busca una dirección ya escrita y dice qué se encontró, SIN elegir por su
 *  cuenta cuando hay dudas.
 *
 *  Es la función que reemplaza al viejo "toma el primer resultado y seguí". La
 *  diferencia importa en un caso concreto y medido: "Los Aromos 120" existe en
 *  Arica y en el valle de Azapa, a nueve kilómetros. Tomando el primero, el
 *  conductor sale con el paquete hacia el lugar equivocado y no se entera hasta
 *  llegar.
 *
 *  Los dos buscadores se consultan SIEMPRE, no en cascada: se necesitan las dos
 *  listas para poder detectar que dos lugares distintos responden al mismo
 *  texto. Google va primero porque tiene los números de casa (ver ./google.ts;
 *  spec 019: antes era Mapbox) y OSM aporta las calles y los lugares. */
export async function ubicarDireccion(direccion: string, senal?: AbortSignal): Promise<ResultadoUbicacion> {
  // Un Plus Code no tiene ambigüedad que resolver: ES la ubicación. Se contesta
  // sin consultar a nadie, y por eso va antes que todo lo demás.
  const codigo = comoPlusCode(direccion);
  if (codigo) {
    const alaPuerta = codigo.sugerencia.confianza === "exacta";
    return {
      // Es lo que dictó el receptor: Ubicada, también el corto (spec 049).
      tipo: "exacta",
      candidatos: [codigo.sugerencia],
      elegida: codigo.sugerencia,
      // Un código de pocos dígitos cubre media cuadra o el barrio entero. Se usa
      // igual —es lo que hay— pero con el tamaño a la vista, porque es la
      // diferencia entre llegar a la puerta y llegar a la esquina.
      advertencia: alaPuerta
        ? null
        : `El Plus Code cubre unos ${Math.round(codigo.precisionMetros)} m: indica la zona, no la puerta.`,
    };
  }

  const { ref, q, dos } = await consultaDe(direccion);
  if (!q) {
    return { tipo: "no_encontrada", candidatos: [], elegida: null, advertencia: "La dirección está vacía." };
  }

  // «X con Y» sin número es una esquina (spec 049): si se cruzan, ahí, sin preguntarle a nadie.
  if (dos && !calleYNumero(q).numero) {
    const esquina = await enLaEsquina(dos);
    if (esquina) return esquina;
  }
  const { r, numeroRevisado } = await buscar(direccion, ref, q, senal);
  // Con número, pero Google dijo que ninguna de las dos calles lo tiene: también la esquina. Si
  // Google no contestó (sin conexión, sin cuota), no se sabe si alguna lo tiene: queda lo que se
  // encontró, Sin ubicar o ⚠ solo la calle, sin la esquina (dueño, 2026-11-29).
  if (dos && numeroRevisado && (r.tipo === "solo_calle" || r.tipo === "no_encontrada")) {
    const esquina = await enLaEsquina(dos);
    if (esquina) return esquina;
  }
  return r;
}

/** La esquina de las dos calles escritas: Ubicada si se cruzan en un solo lugar; si se cruzan en
 *  varios lejos entre sí, elige el conductor (⚠). null si no se cruzan. */
async function enLaEsquina([a, b]: [string, string]): Promise<ResultadoUbicacion | null> {
  const esquinas = await esquinasDe(a, b);
  if (esquinas.length === 0) return null;
  const candidatos: SugerenciaDireccion[] = esquinas.map((e, i) => ({
    id: `esquina:${i}`,
    direccion: `${e.calles[0]} con ${e.calles[1]}`,
    detalle: "Esquina",
    lat: e.lat,
    lng: e.lng,
    soloCalle: false,
    confianza: "exacta",
    coincideNumero: null,
    fuente: "osm",
  }));
  if (candidatos.length === 1) {
    return { tipo: "exacta", candidatos, elegida: candidatos[0], advertencia: `En la esquina de ${candidatos[0].direccion}.` };
  }
  return {
    tipo: "ambigua",
    candidatos,
    elegida: null,
    advertencia: `${esquinas[0].calles[0]} y ${esquinas[0].calles[1]} se cruzan en ${candidatos.length} lugares. Elige cuál es.`,
  };
}

/** Lo que dicen los buscadores y los catálogos de la calle con su número, y si Google contestó por
 *  ese número (también por la otra calle, cuando hay dos): sin eso no se sabe si existe. */
async function buscar(
  direccion: string,
  ref: Referencias,
  q: string,
  senal?: AbortSignal,
): Promise<{ r: ResultadoUbicacion; numeroRevisado: boolean }> {
  // En paralelo: son proveedores distintos y ninguno depende del otro. El
  // espaciado que pide OpenStreetMap lo garantiza su propia fila de turnos (ver
  // nominatim.ts), no una espera acá.
  const [google, osm] = await Promise.all([preguntarAGoogle(q, senal), preguntarANominatim(q, senal)]);
  const primeraVuelta = combinarSugerencias(google ?? [], osm ?? []);

  // El número que quedó colgando de un nombre de calle a medias ("Linderos
  // 3536"). Va acá y no adentro de cada proveedor porque necesita las DOS
  // listas: OSM y el catálogo tienen los nombres de calle correctos y Google los
  // números de casa.
  // Sin respuesta de ninguno de los dos (null, no «sin resultados»), no se le vuelve a
  // preguntar a Google por el nombre oficial: sin conexión cada dirección esperaba dos
  // topes de 12 s y la carga paraba a los ~48 s en vez de ~24 (spec 038, autorizado).
  const sinNadie = google === null && osm === null;
  const completadas = sinNadie ? { puertas: [], sinEseNumero: [] } : await completarNumeroEnCalles(q, primeraVuelta, senal);
  const candidatos = aplicarPuertas(primeraVuelta, completadas);

  const r = clasificar(q, completadas, candidatos, osm === null && (google === null || google.length === 0));

  // Dos calles («LINDEROS CON NEGHME 2480»): el número puede ser de cualquiera de las dos (spec
  // 048). Se le pregunta a Google por la otra con el mismo número y vale la que lo tiene; si son
  // las dos, elige el conductor (dos-calles.ts). Una consulta más, solo en estas direcciones.
  const otra = sinNadie ? null : otraCalleConElNumero(direccion);
  let numeroRevisado = google !== null;
  if (otra) {
    const qOtra = conCalleAprendida(await corregirConCatalogo(normalizarConsulta(otra)));
    const deLaOtra = qOtra ? await preguntarAGoogle(qOtra, senal) : null;
    if (qOtra && deLaOtra === null) numeroRevisado = false;
    const decidido = qOtra ? decidirDosCalles(r, deLaOtra) : null;
    if (decidido) return { r: decidido, numeroRevisado };
  }

  // Una calle que está en varios lugares de Arica (spec 035): cada lugar es una opción con su
  // población y su sector, y la referencia de la guía elige. Sin red también: los lugares viajan
  // en el código. Siempre, sin mirar el número ni si Google dio una puerta (dueño, 2026-11-27,
  // spec 049: «Google me tira a ubicaciones erróneas»): la puerta de Google puede ser la del otro
  // lugar. También con nombre propio: de los 45 repetidos, 37 tienen sus lugares a más de 1,5 km.
  const { calle } = calleYNumero(q);
  const lugares = await lugaresDeCalle(calle);
  if (lugares.length >= 2) return { r: await ubicarEnLugares(q, ref, lugares, candidatos), numeroRevisado };
  // Google confirmó la puerta con ese número en una calle que se escribe distinto: se aprende
  // (dueño, 2026-11-20: «lo de Google igual»), sin esperar a guardarlo.
  if (r.tipo === "exacta" && r.elegida?.fuente === "google") {
    const oficial = calleYNumero(r.elegida.direccion).calle;
    void aprenderCalle(calle, oficial, "google");
  }
  return { r, numeroRevisado };
}

/** La calle de la casa es la que va junto al número; la población de antes y la referencia de
 *  después («con calle 5», «frente a…») no se buscan: confunden al buscador (spec 035, 025). Lo
 *  que la cámara leyó mal se corrige antes de preguntar (spec 044). */
async function consultaDe(direccion: string): Promise<{ ref: Referencias; q: string; dos: [string, string] | null }> {
  const ref = separarReferencias(direccion);
  const dos = dosCallesDe(direccion);
  // «X con Y» sin número: si no se cruzan, se busca la primera calle (⚠ solo la calle, spec 049);
  // «linderos con neghme» entero no lo entiende ningún buscador.
  const sinNumero = dos && !calleYNumero(ref.consulta).numero;
  // Una calle ya aprendida se busca directo con su nombre (spec 044, aprendidas.ts).
  return { ref, dos, q: conCalleAprendida(await corregirConCatalogo(normalizarConsulta(sinNumero ? dos[0] : ref.consulta))) };
}

/** La calle escrita de una dirección, como la busca la app y sin el número: la clave con que se
 *  aprende (spec 044). null si no hay nada que buscar. */
export async function calleEscritaDe(direccion: string): Promise<string | null> {
  if (comoPlusCode(direccion)) return null;
  const ref = separarReferencias(direccion);
  const q = await corregirConCatalogo(normalizarConsulta(ref.consulta));
  return q ? calleYNumero(q).calle : null;
}

/** Lo que ubicarDireccion le preguntará a OpenStreetMap por esta dirección, o null si no le
 *  pregunta nada (un Plus Code, o vacía). Spec 038: el adelanto pregunta exactamente esto. */
export async function consultaOsmDe(direccion: string): Promise<string | null> {
  if (comoPlusCode(direccion)) return null;
  return (await consultaDe(direccion)).q || null;
}

/** Adelanta la consulta a OpenStreetMap de una dirección mientras el conductor revisa las
 *  líneas de la guía (spec 038, autorizado; solo Nominatim, nunca Google): con prioridad baja,
 *  la respuesta queda en la caché del día y ubicarDireccion la encuentra sin esperar la fila.
 *  Nunca lanza; la señal la corta al cerrar, deshacer o tocar «Crear N pedidos». */
export async function adelantarNominatim(direccion: string, senal?: AbortSignal): Promise<void> {
  const q = await consultaOsmDe(direccion);
  if (q && !senal?.aborted) await preguntarANominatim(q, senal, "baja");
}

/** Qué se encontró, con los candidatos de los buscadores ya combinados. */
function clasificar(
  q: string,
  completadas: Awaited<ReturnType<typeof completarNumeroEnCalles>>,
  candidatos: SugerenciaDireccion[],
  sinRespuesta: boolean,
): ResultadoUbicacion {
  if (candidatos.length === 0) {
    return {
      tipo: "no_encontrada",
      candidatos: [],
      elegida: null,
      advertencia:
        "No se encontró la dirección en el mapa. Revísala o pega su Plus Code.",
      // OSM se pregunta siempre; Google solo con número. Sin ninguna respuesta
      // de OSM y nada de Google, lo más probable es que no haya señal.
      sinRespuesta,
    };
  }

  // Ese número existe en más de una calle que se llama como lo escrito: el
  // "Linderos 3536" que está en Linderos Poniente Y en Linderos Oriente. Acá la
  // aplicación no elige, aunque las dos coincidencias sean exactas y estén
  // lejísimo una de otra — son dos avenidas distintas y el único que sabe cuál
  // es el conductor. Si las puertas caen juntas, es UNA calle con dos nombres
  // ("Alejandro Azolas" y "Avenida Alejandro Azola"): no hay nada que elegir.
  if (separados(completadas.puertas)) {
    return {
      tipo: "ambigua",
      candidatos,
      elegida: null,
      advertencia:
        "El número existe en más de una calle con ese nombre. Elige cuál es.",
    };
  }

  // Ambigüedad de verdad: dos candidatos con el MISMO texto de dirección pero en
  // lugares separados. Dos textos distintos no son ambiguos — son dos opciones
  // entre las que el conductor ya puede distinguir leyendo.
  // Dos tramos de la MISMA calle sin número no son ambiguos: una avenida larga
  // viene en varios tramos de OSM. Eso lo resuelve "solo la calle", más abajo.
  const mejor = candidatos[0];
  const gemelos = mejor.soloCalle
    ? []
    : candidatos.filter((c) => !c.soloCalle && normalizar(c.direccion) === normalizar(mejor.direccion));
  const lejano = gemelos.find((c) => distanciaMetros(c, mejor) > METROS_AMBIGUEDAD);

  if (lejano) {
    return {
      tipo: "ambigua",
      candidatos,
      // A propósito null: la aplicación NO elige entre dos lugares distintos con
      // el mismo nombre.
      elegida: null,
      advertencia: `"${mejor.direccion}" aparece en más de un lugar. Elige cuál es.`,
    };
  }

  // Ubicada = la calle con su número: la puerta, o el número dentro de su cuadra que interpola
  // Google (coincideNumero), o un punto de interés con nombre, que ES el destino (dueño,
  // 2026-11-27, spec 049). Lo demás no tiene número —la calle sola, el centro de un barrio—: ⚠
  // solo la calle, sin largo de calle que valga ni «aproximada».
  if (!mejor.soloCalle && (mejor.confianza === "exacta" || mejor.coincideNumero === true)) {
    return { tipo: "exacta", candidatos, elegida: mejor, advertencia: null };
  }
  const ordenados = callesEscritasPrimero(q, candidatos);
  return {
    tipo: "solo_calle",
    candidatos: ordenados,
    elegida: null,
    advertencia:
      "Se encontró la calle, pero no el número: la parada queda a mitad de cuadra. Revisa el número o pega su Plus Code.",
  };
}

/** Las calles sin número que SON la escrita van primero, la más parecida antes:
 *  Un buscador puede poner arriba "Santiago" cuando se escribió "Santiago Arata". */
function callesEscritasPrimero(
  consulta: string,
  candidatos: SugerenciaDireccion[],
): SugerenciaDireccion[] {
  const escrita = calleDeLaConsulta(consulta);
  const calzan = candidatos
    .map((c, orden) => ({ c, orden, m: c.soloCalle ? coincidenciaCalle(escrita, c.direccion) : null }))
    .filter((x): x is { c: SugerenciaDireccion; orden: number; m: Coincidencia } => x.m !== null)
    .sort((a, b) => compararCoincidencias(a.m, b.m) || a.orden - b.orden)
    .map((x) => x.c);
  return [...calzan, ...candidatos.filter((c) => !calzan.includes(c))];
}

/** Solo las coordenadas de la mejor coincidencia, o null.
 *
 *  Para la dirección de la EMPRESA (punto de partida de la ruta), donde no hay a
 *  quién preguntar y una coordenada aproximada es mejor que ninguna.
 *
 *  Para un pedido que el conductor está mirando hay que usar ubicarDireccion(): esta
 *  se queda con la mejor coincidencia sin decir que había otra. */
export async function geocodificarDireccion(direccion: string): Promise<Coordenada | null> {
  const r = await ubicarDireccion(direccion);
  const punto = r.elegida ?? r.candidatos[0];
  return punto ? { lat: punto.lat, lng: punto.lng } : null;
}
