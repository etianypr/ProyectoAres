// Dónde se entrega una parada cuando la casa está dentro de un condominio (dueño,
// 2026-11-12, spec 031: «siempre se entra por la entrada del condominio»; con la
// definición del dueño del 2026-12-03).
//
// El problema: Google ubica un departamento en el techo de su edificio, y la calle
// más cercana a ese punto puede ser una que pasa por detrás del condominio, por la
// que no se entra. En la ruta del 10-11 una parada quedó en un camino de tierra
// detrás de su condominio, y la ruta dio la vuelta completa al Centro Ecuestre para
// llegar ahí (+2,2 km).
//
// Un condominio es un grupo de casas o departamentos detrás de un portón que impide
// el paso. OpenStreetMap trae sus calles internas (privadas, pasajes de
// estacionamiento y entradas de auto) y, en algunos, también el portón.
//
// Cómo se resuelve:
// 1. ¿La casa está dentro de un condominio? Sí, si la dirección trae una casa o un
//    departamento numerado, o dice que es un condominio («depto 304», «casa B»,
//    «block 3», «Condominio …»: esDireccionDeCondominio, en consulta.ts), y la
//    calle interna más cercana a la casa está a 120 m o menos y a no más de 20 m
//    más lejos que la calle pública más cercana. Si la dirección no lo dice, también
//    cuenta cuando el punto de Google cae dentro: su calle interna está igual de
//    cerca que la pública, con 2 m de margen. Así se detectó la parada del 10-11, y
//    el dueño pidió mantenerlo (2026-12-03).
// 2. ¿Por dónde se entra? Por el portón. Si el condominio tiene más de una entrada,
//    depende de lo que prefiera el destinatario: por lo general, la más cercana a
//    su block, así que se elige el portón más cercano a la casa, por dentro. Si el
//    mapa no tiene el portón (en Arica, 126 de 169 condominios no lo tienen
//    anotado), la entrada es la salida más cercana a la casa: el cruce donde sus
//    calles internas llegan a una calle pública (dueño, 2026-12-03).
// 3. La parada se entrega en esa calle pública, justo en la entrada: la ruta llega
//    hasta la entrada del condominio y se entrega ahí. «Navegar» y Google Maps
//    también van a la entrada (destinoParaNavegar, en ruta-por-calles.ts).
//
// Si la casa no está en un condominio, la parada queda en la calle que dice su
// dirección, si pasa a 60 m o menos del punto (terreno 2026-12-03: «el punto y el
// final de la ruta quedaron lejos de donde realmente era»). Antes quedaba en la calle
// más cercana por distancia, sin mirar el nombre: si el punto de Google caía más
// cerca de la calle de atrás o de la que dobla en la esquina, la ruta terminaba ahí.
// Si la calle de la dirección no pasa cerca (o la dirección es un Plus Code), la más
// cercana, como antes. En un condominio también se prefiere esa calle cuando en la
// entrada se juntan varias.
//
// En la red, un «nodo» es un cruce (o el extremo de una calle) y una «arista» es un
// tramo de calle entre dos nodos (grafo.ts). Todo se calcula en el teléfono, sin
// consultar a nadie.
import type { Coordenada } from "@/lib/geo/coordenada";
import { esDireccionDeCondominio } from "@/lib/geo/geocoding/consulta";
import { clase, PRIVADA, SIN_PARADA, type Red } from "./grafo";
import { callesDeLaDireccion, nombresDeLasCalles } from "./nombres";
import { dondeSePara, pegarALaRed } from "./pegar";

/** ¿El tramo `k` es una calle interna de un condominio? Lo es si es privada, o si
 *  es un pasaje de estacionamiento o una entrada de auto (scripts/generar-red.mjs
 *  los marca como calle de servicio donde no se para). No cuentan las calles de
 *  servicio públicas ni los pasajes abiertos con nombre de calle, como Mosa
 *  (spec 031): en esos se para frente a la casa. */
export const esInterna = (red: Red, k: number) => !!(red.codigo[k] & PRIVADA) || (clase(red.codigo[k]) === 7 && !!(red.codigo[k] & SIN_PARADA));
/** ¿El tramo `k` es una calle pública donde el auto puede parar? */
const esPublica = (red: Red, k: number) => !esInterna(red, k) && dondeSePara(red, k);

/** Si la dirección no dice que es un condominio, la calle interna puede estar hasta
 *  2 m más lejos que la pública y la casa igual cuenta como dentro. El punto de
 *  Google cae sobre el edificio, no sobre la calle, así que las dos distancias casi
 *  nunca son iguales. */
const HOLGURA_DENTRO_M = 2;
/** Si la dirección dice que es un condominio, la calle interna puede estar hasta
 *  20 m más lejos: un block pegado al muro queda más cerca de la calle de atrás que
 *  de su pasaje interno. Con más de 20 m, el pasaje suele ser de otro condominio,
 *  al otro lado de la calle. Es un supuesto que hay que medir en terreno. */
const HOLGURA_CON_DIRECCION_M = 20;
/** Sin ninguna calle interna a 120 m o menos, la casa no está en un condominio. */
const RADIO_INTERNA_M = 120;
/** Buscando la entrada, no se recorren más de 2 km por dentro del condominio. */
const TOPE_POR_DENTRO_M = 2000;
/** Un portón a 50 m o menos de una salida, por dentro, es el portón de esa salida.
 *  En el mapa el portón suele estar unos metros adentro, no justo en la esquina. */
const PORTON_EN_LA_SALIDA_M = 50;
/** Una salida con portón gana a la salida más cercana si queda hasta 500 m más
 *  lejos por dentro. Un condominio de Arica mide unos cientos de metros: más lejos,
 *  el portón ya no es de ese condominio. */
const PORTON_MAS_LEJOS_M = 500;
/** La calle que dice la dirección se usa si pasa a 60 m o menos del punto. El punto de
 *  Google cae en el techo de la casa, a unos 10 a 30 m de su calle; más lejos que esto,
 *  lo más probable es que la calle con ese nombre no sea la de la casa. */
const RADIO_SU_CALLE_M = 60;

/** Una parada con la dirección de su pedido: entregaEn la mira para saber si la
 *  casa está en un condominio y cuál es su calle. Así viaja cada parada a todo lo que pregunta dónde
 *  se entrega: el orden de la ruta, la línea del mapa, «Navegar», la línea nueva
 *  cuando el auto se desvía y las distancias al dejar una parada como pendiente o
 *  invertir la ruta.
 *  La partida y la llegada van sin dirección. La dirección no sale del teléfono: a
 *  OpenRouteService va solo el punto. */
export type PuntoDeEntrega = Coordenada & { direccion?: string | null };

/** De un pedido, solo su punto y su dirección: lo que necesita entregaEn. El resto
 *  del pedido no viaja con la parada. */
export function puntoDeEntrega(p: { lat: number; lng: number; direccion?: string | null }): PuntoDeEntrega {
  return { lat: p.lat, lng: p.lng, direccion: p.direccion ?? null };
}

/** Dónde queda la parada en la red: en qué tramo de calle (`arista`), en qué parte
 *  de ese tramo (`fraccion`: 0 al comienzo, 1 al final), y si la casa está en un
 *  condominio, el punto de su entrada (`entrada`; null si no está en uno).
 *  `destino` es adónde mandar a Google Maps cuando no es el punto de la casa: la
 *  entrada del condominio, o el punto de la calle de la dirección cuando la calle
 *  más cercana a la casa es otra (si no, Google llegaría por esa otra). */
export type Entrega = { arista: number; fraccion: number; entrada: Coordenada | null; destino: Coordenada | null };

/** Lo que entregaEn saca de la dirección: si dice que es un condominio y qué calles
 *  nombra. Se recuerda por dirección (una misma parada se pregunta muchas veces) y se
 *  olvida al cerrar el día, con lo demás que viene de los pedidos (olvidarEntregas). */
type DeLaDireccion = { diceCondominio: boolean; calles: string[] };
const porDireccion = new Map<string, DeLaDireccion>();
function deLaDireccion(direccion: string | null | undefined): DeLaDireccion {
  if (!direccion) return { diceCondominio: false, calles: [] };
  let datos = porDireccion.get(direccion);
  if (!datos) porDireccion.set(direccion, (datos = { diceCondominio: esDireccionDeCondominio(direccion), calles: callesDeLaDireccion(direccion) }));
  return datos;
}

/** La clave con que se recuerda dónde se entrega una parada: su punto, si la dirección
 *  dice que es un condominio y las calles que nombra. medir.ts la usa para lo mismo. */
export function claveDeEntrega(p: PuntoDeEntrega): string {
  const { diceCondominio, calles } = deLaDireccion(p.direccion);
  return `${p.lat.toFixed(6)},${p.lng.toFixed(6)}|${diceCondominio ? "condominio" : ""}|${calles.join("|")}`;
}

// Cada parada se calcula una sola vez por red: el armado de la ruta, la línea del
// mapa y la navegación preguntan muchas veces por la misma.
let recordadas = new WeakMap<Red, Map<string, Entrega | null>>();
/** Las calles de la red que nombra cada dirección (filas de `red.nombres`). */
let filasPorCalles = new WeakMap<Red, Map<string, Set<number>>>();

/** Olvida lo calculado con las direcciones del día (al cerrar el día,
 *  olvidar-memorias.ts). */
export function olvidarEntregas(): void {
  porDireccion.clear();
  recordadas = new WeakMap();
  filasPorCalles = new WeakMap();
}

/** Dónde se entrega lo que va a `punto`: si la casa está en un condominio, en la
 *  calle pública, justo en su entrada; si no, en la calle de su dirección si pasa
 *  cerca, o en la más cercana. null si no hay cerca ninguna calle donde parar. */
export function entregaEn(red: Red, punto: PuntoDeEntrega): Entrega | null {
  let memoria = recordadas.get(red);
  if (!memoria) recordadas.set(red, (memoria = new Map()));
  const k = claveDeEntrega(punto);
  if (memoria.has(k)) return memoria.get(k)!;
  const { diceCondominio, calles } = deLaDireccion(punto.direccion);
  const entrega = calcular(red, punto, diceCondominio, filasDe(red, calles));
  memoria.set(k, entrega);
  return entrega;
}

function filasDe(red: Red, calles: string[]): Set<number> {
  let porCalles = filasPorCalles.get(red);
  if (!porCalles) filasPorCalles.set(red, (porCalles = new Map()));
  const k = calles.join("|");
  let filas = porCalles.get(k);
  if (!filas) porCalles.set(k, (filas = nombresDeLasCalles(red, calles)));
  return filas;
}

/** El punto de la entrada del condominio donde está `punto`, o null si la casa no
 *  está en un condominio. */
export function entradaDelCondominio(red: Red, punto: PuntoDeEntrega): Coordenada | null {
  return entregaEn(red, punto)?.entrada ?? null;
}

/** `filas`: las calles de la red que nombra la dirección (vacío si no nombra ninguna). */
function calcular(red: Red, punto: Coordenada, diceCondominio: boolean, filas: Set<number>): Entrega | null {
  const esSuCalle = (k: number) => filas.has(red.nombreDe[k]);
  // La calle más cercana donde se puede parar y la calle interna más cercana, a 120 m
  // o menos.
  const publica = pegarALaRed(red, punto);
  const interna = pegarALaRed(red, punto, RADIO_INTERNA_M, esInterna);
  // La calle de la dirección, si pasa a 60 m o menos.
  const deSuCalle = filas.size > 0 ? pegarALaRed(red, punto, RADIO_SU_CALLE_M, (r, k) => esSuCalle(k) && dondeSePara(r, k)) : null;
  const enLaCalle = deSuCalle ?? publica;
  // Si la más cercana es otra calle, Google Maps tiene que ir a la de la dirección:
  // con el punto de la casa llegaría por la más cercana.
  const otraCalle = deSuCalle != null && publica != null && !esSuCalle(publica.arista);
  // Fuera de un condominio: la calle de la dirección o, si no pasa cerca, la más cercana.
  const comoSiempre = enLaCalle
    ? { arista: enLaCalle.arista, fraccion: enLaCalle.fraccion, entrada: null, destino: otraCalle ? deSuCalle.punto : null }
    : null;
  // Paso 1: la casa está en un condominio si su calle interna queda a lo más 2 m más
  // lejos que la de siempre, o a lo más 20 m si la dirección dice que es uno.
  const holgura = diceCondominio ? HOLGURA_CON_DIRECCION_M : HOLGURA_DENTRO_M;
  if (!interna || (publica && interna.metros > publica.metros + holgura)) return comoSiempre;
  // Paso 2: la entrada.
  const nodo = entradaPorDentro(red, interna.arista, interna.fraccion);
  // Sin salida a una calle pública a 2 km o menos por dentro: se deja como siempre.
  if (nodo < 0) return comoSiempre;
  // Paso 3: la calle pública de la entrada. Pueden juntarse varias ahí: la parada va
  // en la que dice la dirección y, si no está, en la más ancha (la de clase más baja:
  // una avenida antes que un pasaje).
  const mejor = (k: number, calle: number) =>
    calle < 0 || (esSuCalle(k) !== esSuCalle(calle) ? esSuCalle(k) : clase(red.codigo[k]) < clase(red.codigo[calle]));
  let calle = -1;
  for (let s = red.salenInicio[nodo]; s < red.salenInicio[nodo + 1]; s++) {
    const k = red.salen[s] >> 1;
    if (esPublica(red, k) && mejor(k, calle)) calle = k;
  }
  // Una calle de un solo sentido que solo LLEGA a la entrada no aparece entre las
  // que salen de ella: se busca entre todas las calles que tocan ese cruce.
  if (calle < 0) {
    for (let k = 0; k < red.nAristas && calle < 0; k++) {
      if ((red.desde[k] === nodo || red.hasta[k] === nodo) && esPublica(red, k)) calle = k;
    }
  }
  // Ninguna calle pública donde parar en la entrada: se deja como siempre.
  if (calle < 0) return comoSiempre;
  // Si la dirección no dice que es un condominio, el condominio se adivinó por el mapa
  // (una calle interna, un estacionamiento o una entrada de auto, igual de cerca que
  // la calle). Entonces manda la calle de la dirección, si pasa cerca y la entrada no
  // da a ella: si no, la ruta terminaba en la salida del estacionamiento del lado, a
  // veces en otra cuadra (terreno 2026-12-03).
  if (!diceCondominio && deSuCalle && !esSuCalle(calle)) return comoSiempre;
  // La parada queda en el extremo de esa calle que toca la entrada. Una casa con su
  // propia entrada de auto (el mapa la trae como calle interna) queda igual: en la
  // calle, en la boca de esa entrada.
  const entrada = { lat: red.lat[nodo], lng: red.lng[nodo] };
  return { arista: calle, fraccion: red.desde[calle] === nodo ? 0 : 1, entrada, destino: entrada };
}

/**
 * Busca la entrada del condominio (paso 2). Parte desde la casa, que está en el
 * tramo interno `arista` (en la parte `fraccion`), y avanza solo por calles
 * internas, sin mirar su sentido, revisando primero los cruces más cercanos, hasta
 * 2 km. Cada cruce que toca una calle pública donde se puede parar es una salida.
 *
 * Gana la salida más cercana que tiene un portón a 50 m o menos por dentro, si
 * queda hasta 500 m más lejos que la salida más cercana; si no hay ninguna así, la
 * salida más cercana. Devuelve el número de ese cruce (nodo), o −1 si no hay
 * ninguna salida.
 */
function entradaPorDentro(red: Red, arista: number, fraccion: number): number {
  const tocan = tocanPorNodo(red);
  // La distancia más corta conocida desde la casa a cada cruce, y los cruces que
  // faltan por revisar.
  const distancia = new Map<number, number>();
  const pendientes: [number, number][] = [];
  // Anota un cruce si se llega a él por un camino más corto que antes y sin pasar
  // el tope de 2 km.
  const poner = (nodo: number, d: number) => {
    if (d > TOPE_POR_DENTRO_M || d >= (distancia.get(nodo) ?? Infinity)) return;
    distancia.set(nodo, d);
    pendientes.push([d, nodo]);
  };
  // Desde la casa se puede salir hacia los dos extremos de su tramo.
  poner(red.desde[arista], fraccion * red.largo[arista]);
  poner(red.hasta[arista], (1 - fraccion) * red.largo[arista]);
  // Las salidas, de la más cercana a la más lejana.
  const salidas: number[] = [];
  // Hasta dónde seguir buscando. Desde la primera salida bastan 550 m más: otra
  // salida con portón puede quedar hasta 500 m más lejos, y su portón, 50 m adentro.
  let hasta = TOPE_POR_DENTRO_M;
  while (pendientes.length > 0) {
    // Se revisa el cruce pendiente más cercano. En un condominio son pocos cruces,
    // así que basta con buscarlo en la lista.
    let menor = 0;
    for (let i = 1; i < pendientes.length; i++) if (pendientes[i][0] < pendientes[menor][0]) menor = i;
    const [d, nodo] = pendientes.splice(menor, 1)[0];
    // A este cruce ya se llegó antes por un camino más corto.
    if (d > (distancia.get(nodo) ?? Infinity)) continue;
    if (d > hasta) break;
    if (tocan[nodo].some((k) => esPublica(red, k))) {
      if (salidas.length === 0) hasta = Math.min(TOPE_POR_DENTRO_M, d + PORTON_MAS_LEJOS_M + PORTON_EN_LA_SALIDA_M);
      salidas.push(nodo);
      // Por una salida no se sigue: al otro lado de la calle empieza otro lugar, que
      // puede ser otro condominio con su propio portón.
      continue;
    }
    // Si no, se sigue por las calles internas que tocan este cruce.
    for (const k of tocan[nodo]) {
      if (!esInterna(red, k)) continue;
      poner(red.desde[k] === nodo ? red.hasta[k] : red.desde[k], d + red.largo[k]);
    }
  }
  if (salidas.length === 0) return -1;
  const primera = distancia.get(salidas[0])!;
  for (const salida of salidas) {
    if (distancia.get(salida)! > primera + PORTON_MAS_LEJOS_M) break;
    if (tienePorton(red, salida, tocan, distancia)) return salida;
  }
  return salidas[0];
}

/** ¿Hay un portón (o una barrera) en esta salida, o a 50 m o menos por dentro?
 *  Solo se miran los cruces a los que se llegó desde la casa (`alcanzados`): así
 *  no cuenta el portón de otro condominio que sale a la misma esquina. */
function tienePorton(red: Red, salida: number, tocan: number[][], alcanzados: Map<number, number>): boolean {
  const vistos = new Map<number, number>([[salida, 0]]);
  const cola = [salida];
  while (cola.length > 0) {
    const nodo = cola.shift()!;
    if (red.cerrado[nodo] !== 0) return true;
    const d = vistos.get(nodo)!;
    for (const k of tocan[nodo]) {
      if (!esInterna(red, k)) continue;
      const otro = red.desde[k] === nodo ? red.hasta[k] : red.desde[k];
      const dOtro = d + red.largo[k];
      if (dOtro > PORTON_EN_LA_SALIDA_M || !alcanzados.has(otro) || dOtro >= (vistos.get(otro) ?? Infinity)) continue;
      vistos.set(otro, dOtro);
      cola.push(otro);
    }
  }
  return false;
}

const tocanRecordado = new WeakMap<Red, number[][]>();
/** Para cada cruce (nodo), los tramos (aristas) que lo tocan, sin mirar el
 *  sentido. Se arma una sola vez por red. */
function tocanPorNodo(red: Red): number[][] {
  const listo = tocanRecordado.get(red);
  if (listo) return listo;
  const tocan: number[][] = Array.from({ length: red.nNodos }, () => []);
  for (let k = 0; k < red.nAristas; k++) {
    tocan[red.desde[k]].push(k);
    if (red.hasta[k] !== red.desde[k]) tocan[red.hasta[k]].push(k);
  }
  tocanRecordado.set(red, tocan);
  return tocan;
}
