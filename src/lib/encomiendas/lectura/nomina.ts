// La nómina de reparto de Starken (el rollo impreso de la sucursal) → OF + destino.
// Puro. Formato visto en terreno (dueño, 2026-11-11), un bloque por encargo:
//
//   NUMERO           ENCARGOS
//   OF     TOTAL DOCTOS BULTOS  DESTINATARIO   COMUNA
//   200000001 1  0  1   <nombre>       ARICA
//   DIRECCION
//   21 DE MAYO 123 .
//   VALOR $   FORMA PAGO   DD
//   0         CTAC         0
//   ==========================
//
// A diferencia de la guía, la nómina trae el NOMBRE del destinatario: aquí no se
// lee (sale de la etiqueta, spec 021) y la nómina no puede ir a la IA ni a Cloud
// Vision. Se toma solo la OF y la dirección, sin contar con el orden de las
// columnas: con el papel curvo ML Kit puede entregar el nombre antes que la OF.

import { LARGO_OF, ofValida } from "../paquete";
import { distancia } from "./etiqueta/votos";
import { limpiarDestino } from "./guia";

/** La fila de datos empieza con la OF: 7 a 10 dígitos al comienzo del renglón
 *  (el RUT del encabezado lleva guion y el furgón tiene 5). */
const FILA_OF = /^\s*(\d{7,10})(?=\s|$)/;
/** «DIRECCION», también como la lee ML Kit («D1RECCION», «DIRECCI0N»), con la
 *  dirección en el mismo renglón o en el siguiente. */
const DIRECCION = /^\s*D[I1L]RECC[I1L][O0Ó]N\b\s*:?\s*(.*)$/i;
/** La primera palabra del renglón y lo que sigue (la dirección, si vino en el mismo renglón). */
const PRIMERA_PALABRA = /^\s*([^\s:]+):?\s*(.*)$/;

/** El título «DIRECCION» de un encargo: lo que sigue en el renglón (la dirección, o "" si viene en
 *  el siguiente), o null si el renglón no es el título. Spec 039 (terreno 2026-11-18): en una fila la
 *  OF, la dirección y el pie se leían bien, pero el título salía «VLRECCION», «LRECCION» o
 *  «4LRECCION» en todos los cuadros, y sin el título el encargo nunca se armaba: una sola OF de la
 *  boleta no se leía nunca. Vale una primera palabra a 2 letras o menos de «DIRECCION» («SECCION»
 *  y «ELECCION», que pueden empezar una dirección, quedan a 3). */
function tituloDireccion(renglon: string): string | null {
  const exacto = renglon.match(DIRECCION);
  if (exacto) return exacto[1];
  const partes = renglon.match(PRIMERA_PALABRA);
  if (!partes) return null;
  const palabra = partes[1].toUpperCase().replace(/Ó/g, "O").replace(/0/g, "O").replace(/1/g, "I");
  if (palabra.length < 7 || palabra.length > 11) return null;
  return distancia(palabra, "DIRECCION") <= 2 ? partes[2] : null;
}
const esTituloDireccion = (renglon: string) => tituloDireccion(renglon) != null;
/** Lo que viene después de la dirección: el pie del bloque o el encabezado del
 *  siguiente. Un renglón vacío o de signos («=====») también la cierra. */
// Las palabras del pie como palabras enteras: dentro de otra («PLATAFORMA», «LOS VALORES») cortaban
// la dirección y el encargo no se formaba (medido con scripts/medir-lectura.mjs, 2026-12-01: se
// perdían 4 de cada 10). «FORMAPAGO» pegado (ML Kit junta las palabras del pie) sigue valiendo.
const FIN_DIRECCION =
  /(?<!\p{L})(?:VAL[O0]R[S$5]?|F[O0]RMA|PAG[O0]|NUMER[O0]S?|ENCARG\p{L}*|DESTINATAR\p{L}*|C[O0]MUNA)(?!\p{L})|F[O0]RMA\s*PAG[O0]|^\s*DD\s*$|^[\s=_.-]*$/iu;
/** «DD» es el título de la última columna del pie («VALOR $ FORMA PAGO DD»), a la derecha.
 *  Con el papel inclinado queda a la altura del renglón de la dirección y se le pegaba al
 *  final («… 4501 DD»; dueño, 2026-11-15). Con «DD» y sin él eran dos direcciones distintas
 *  para los votos, y en la guía ganaba la más larga: la que traía el «DD». */
const DD_AL_FINAL = /\s+DD\s*$/i;
/** El encabezado de un bloque: la OF que venía antes ya no es de este bloque. */
const ENCABEZADO = /NUMER[O0]|ENCARG|D[O0]CT[O0]S|BULT[O0]S|^[\s=_-]{4,}$/i;
/** Una dirección más larga que esto (en renglones) es que se mezcló otra cosa. */
const MAX_RENGLONES = 3;

/** Un bloque entero de la nómina y en qué renglones del texto estaba (para marcarlo
 *  sobre la cámara): `hasta` es su último renglón, el pie «VALOR $ …» con sus valores
 *  si se leyeron. `bultos`: la columna BULTOS de su fila, o null si no se leyó entera. */
type BloqueNomina = { of: string; destino: string; filaOf: number; filasDireccion: number[]; hasta: number; bultos: number | null };

/** La fila de un encargo con sus números chicos: «OF TOTAL DOCTOS BULTOS». */
const FILA_CON_NUMEROS = /^\s*(\d{7,10})((?:[ \t]+\d{1,2}){1,3})(?=\s|$)/;

/** Los BULTOS de la fila de un encargo (dueño, 2026-11-16: el total de la boleta es de
 *  bultos, no de OF): el tercer número chico después de la OF, o el segundo si ML Kit le
 *  pegó el TOTAL a la OF (10 dígitos, ver `ofDeRenglon`). Con menos números, null: ese
 *  cuadro no vota (spec 036). */
export function bultosDeRenglon(renglon: string): number | null {
  const fila = renglon.match(FILA_CON_NUMEROS);
  if (!fila) return null;
  const chicos = fila[2].trim().split(/\s+/).map(Number);
  const bultos = fila[1].length > LARGO_OF ? chicos[1] : chicos[2];
  return bultos ?? null;
}

/** El total impreso al final de la boleta: «TOTAL BULTOS: 52» (dueño, 2026-11-16), en un
 *  solo renglón. */
const TOTAL_BULTOS = /T[O0]TAL[ \t]*(?:DE[ \t]*)?BULT[O0]S?[ \t]*:?[ \t]*(\d{1,4})(?!\d)/i;

export function totalDeBultos(texto: string): number | null {
  const total = texto.match(TOTAL_BULTOS);
  return total ? Number(total[1]) : null;
}

/** El pie del bloque, después de la dirección: «VALOR $ FORMA PAGO DD» y sus valores. */
const PIE = /VAL[O0]R|F[O0]RMA|PAG[O0]/i;

/** La OF de una fila de datos, o null si el renglón no empieza con una. ML Kit a
 *  veces pega el TOTAL a la OF («2000000011»): la OF tiene a lo más 9 dígitos, los
 *  que le da el código de barras. */
export function ofDeRenglon(renglon: string): string | null {
  const fila = renglon.match(FILA_OF);
  return fila ? ofValida(fila[1].slice(0, LARGO_OF)) : null;
}

/** Los bloques enteros de los renglones de la nómina (un cuadro de la cámara o una
 *  foto). Un bloque cortado en el borde (sin su OF o sin el renglón que cierra la
 *  dirección) no se toma: otro cuadro lo trae entero. */
export function bloquesNomina(renglones: string[]): BloqueNomina[] {
  return piezasNomina(renglones).bloques;
}

/** Un encargo que no entró entero al cuadro (spec 034: el celular y la boleta se mueven,
 *  y exigir el encargo entero botaba casi todos los cuadros). `destino`: la dirección
 *  llegó al borde del cuadro sin el renglón que la cierra, así que puede venir cortada;
 *  null si solo se vio la fila de la OF. */
type PiezaNomina = { of: string; destino: string | null; filaOf: number };

/** Los encargos enteros de un cuadro y, aparte, las piezas: las OF que se leyeron sin su
 *  dirección entera. Las piezas votan los dígitos de la OF (barrido-nomina.ts). */
export function piezasNomina(renglones: string[]): { bloques: BloqueNomina[]; piezas: PiezaNomina[] } {
  const bloques: BloqueNomina[] = [];
  const abiertas = new Map<number, string>();
  const filasOf: { valor: string; fila: number }[] = [];
  let of: { valor: string | null; fila: number } | null = null;
  for (let i = 0; i < renglones.length; i++) {
    const renglon = renglones[i];
    if (FILA_OF.test(renglon)) {
      of = { valor: ofDeRenglon(renglon), fila: i };
      if (of.valor) filasOf.push({ valor: of.valor, fila: i });
      continue;
    }
    const enElRenglon = tituloDireccion(renglon);
    if (enElRenglon == null) {
      if (ENCABEZADO.test(renglon)) of = null;
      continue;
    }
    const partes = enElRenglon.trim() ? [enElRenglon] : [];
    let j = i + 1;
    for (; j < renglones.length && partes.length <= MAX_RENGLONES; j++) {
      const s = renglones[j];
      if (FILA_OF.test(s) || esTituloDireccion(s) || FIN_DIRECCION.test(s)) break;
      partes.push(s);
    }
    const cerrada = j < renglones.length && partes.length <= MAX_RENGLONES;
    const destino = limpiarDestino(partes.join(" ").replace(DD_AL_FINAL, ""));
    if (of?.valor && destino && cerrada) {
      // El pie es del bloque, y el renglón que le sigue (sus valores) también, si no
      // empieza el bloque siguiente.
      let hasta = j - 1;
      if (PIE.test(renglones[j])) {
        hasta = j;
        const valores = renglones[j + 1];
        if (valores != null && !FILA_OF.test(valores) && !esTituloDireccion(valores) && !ENCABEZADO.test(valores)) hasta = j + 1;
      }
      bloques.push({
        of: of.valor,
        destino,
        filaOf: of.fila,
        filasDireccion: Array.from({ length: j - i }, (_, k) => i + k),
        hasta,
        bultos: bultosDeRenglon(renglones[of.fila]),
      });
    } else if (of?.valor && destino && j >= renglones.length && partes.length <= MAX_RENGLONES) {
      // La dirección llegó al final del cuadro: no se sabe si sigue en otro renglón.
      abiertas.set(of.fila, destino);
    }
    of = null;
    i = j - 1;
  }
  const enBloque = new Set(bloques.map((b) => b.filaOf));
  const piezas = filasOf
    .filter((f) => !enBloque.has(f.fila) && (abiertas.has(f.fila) || esFilaDeEncargo(renglones, f.fila)))
    .map((f): PiezaNomina => ({ of: f.valor, destino: abiertas.get(f.fila) ?? null, filaOf: f.fila }));
  return { bloques, piezas };
}

/** La fila de un encargo: la OF y después TOTAL, DOCTOS y BULTOS («200000001 1 0 1 …»). */
const FILA_DE_DATOS = /^\s*\d{7,10}(\s+\d{1,2}){2,3}(?=\s|$)/;
/** El renglón de los títulos de las columnas, justo antes de la fila del encargo. */
const COLUMNAS = /T[O0]TAL|D[O0]CT[O0]S|BULT[O0]S|DESTINATAR|C[O0]MUNA/i;

/** ¿Este renglón que empieza con un número largo, y que no trae su dirección en el cuadro,
 *  es la fila de un encargo? Solo si tiene la forma de la fila de datos o viene justo
 *  después de los títulos de las columnas. El encabezado de la nómina (el RUT, el número
 *  de la nómina) y su pie también traen números largos, y sin esto quedaban como una OF
 *  «a medias» que nunca se confirmaba (terreno 2026-11-15). */
function esFilaDeEncargo(renglones: string[], fila: number): boolean {
  if (FILA_DE_DATOS.test(renglones[fila])) return true;
  return [renglones[fila - 1], renglones[fila - 2]].some((r) => r != null && COLUMNAS.test(r));
}

/** Las OF y sus destinos de un texto de la nómina. */
export function leerNomina(texto: string): { of: string; destino: string }[] {
  return bloquesNomina(texto.split(/\r?\n/)).map(({ of, destino }) => ({ of, destino }));
}
