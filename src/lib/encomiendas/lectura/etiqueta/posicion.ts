// El texto de una etiqueta según DÓNDE está cada renglón (dueño, 2026-12-01: «el mejor escáner de
// etiquetas»). ML Kit entrega los renglones en el orden de sus bloques, y eso no siempre es el
// orden en que se lee una etiqueta. Esto va POR DELANTE de `leerEtiqueta`: ordena y recorta los
// renglones y le pasa texto, así las reglas de cada formato (formatos.ts) no cambian. Puro.
//
//   · Dos columnas (REMITENTE | DESTINATARIO lado a lado): ML Kit las daba renglón por renglón
//     cruzado («TIENDA SPA / ANA ROJAS / Tel tienda / Tel Ana») y el nombre y el teléfono salían
//     del remitente. Se leen primero una columna entera y después la otra.
//   · Con la caja del código de Starken (APK 1.17.0): solo los renglones de la etiqueta de ese
//     código. La caja vecina y el adhesivo de Mercado Libre quedan fuera; con dos códigos en el
//     cuadro, cada renglón va al código más cercano (antes ese cuadro se botaba entero).
// Sin cajas (texto pegado, una APK anterior), el texto va como llegó.

import type { CodigoEtiqueta } from "../codigo-barras";
import { codigosEnLaFoto } from "../codigo-barras";
import { comparable } from "./normalizar";
import { CLAVES } from "./formatos";
import { conClaveBienEscrita } from "./claves-mal-leidas";
import { digitosLeidos } from "./campos";

export type Caja = { x: number; y: number; ancho: number; alto: number };
/** `numeros`: las palabras de ≥ 7 dígitos con la confianza de ML Kit en cada carácter (la APK las
 *  manda desde la spec 036; antes no vienen). */
export type RenglonConCaja = Caja & { texto: string; numeros?: { texto: string; confianzas: number[] }[] };

/** Un dígito con menos confianza que esto no vota: la misma regla que la nómina (barrido-nomina.ts). */
const CONFIANZA_MINIMA = 0.5;
/** Un celular en el renglón, junto («912345678») o en grupos («+56 9 1234 5678»). */
// También sin el 9 delante («1234 5678»): el lector de la etiqueta se lo agrega (revisión 2026-12-02).
// Un RUT («11111111-1») no es teléfono.
const CELULAR = /(?<!\d)(?:\+?56[\s.-]?)?(?:9[\s.-]?)?\d(?:[\s.-]?\d){7}(?!\d|-[\dkK])/g;

/** Los renglones con el celular entero cambiado por «?» si alguno de sus dígitos es dudoso: ese
 *  cuadro no vota el teléfono (tapar solo el dígito dejaba 8 y se le anteponía un 9). Un brillo
 *  sobre la etiqueta hacía salir el mismo dígito mal en varios cuadros seguidos y quedaba firme
 *  (medido con pruebas/etiqueta-sintetica.mjs, 2026-12-01); ML Kit casi siempre lo marca con poca
 *  confianza. Desde la APK 1.17.0 también vienen los grupos cortos del celular impreso en grupos.
 *  Solo los celulares: la OF impresa y el código siguen como vienen. */
export function sinDigitosDudosos<R extends RenglonConCaja>(renglones: R[]): R[] {
  return renglones.map((r) => {
    // Del mismo largo que el original: las posiciones de las palabras siguen sirviendo.
    let texto = sinLetrasEnNumeros(r.texto);
    if (r.numeros?.length) {
      // Dónde está cada palabra con su confianza, en orden. Una letra con poca confianza dentro del
      // número cuenta como un dígito dudoso (revisión del 2026-12-04).
      const palabras: { desde: number; hasta: number; dudosa: boolean }[] = [];
      let cursor = 0;
      for (const n of r.numeros) {
        if (n.confianzas.length !== n.texto.length) continue;
        const desde = r.texto.indexOf(n.texto, cursor);
        if (desde < 0) continue;
        cursor = desde + n.texto.length;
        palabras.push({ desde, hasta: cursor, dudosa: n.confianzas.some((c, i) => /[\d\p{L}]/u.test(n.texto[i]) && c < CONFIANZA_MINIMA) });
      }
      texto = texto.replace(CELULAR, (celular, desde: number) => {
        const hasta = desde + celular.length;
        const dudoso = palabras.some((p) => p.dudosa && p.desde < hasta && p.hasta > desde);
        return dudoso ? celular.replace(/\d/g, "?") : celular;
      });
    }
    return texto === r.texto ? r : { ...r, texto };
  });
}

/** Un número con una letra pegada que no es la de un dígito (digitosLeidos traduce O, I, l y S):
 *  «TEL: 56912345B78», «91234567B». Quedaban 8 dígitos y se les anteponía un 9: un teléfono
 *  equivocado con cara de válido (revisión del 2026-12-04: 15 de 280 lecturas simuladas). Se tapa
 *  entero, como un dígito dudoso: no se adivina qué dígito era la letra. */
const NUMERO_CON_LETRAS = /(?<![\p{L}\d|])\+?[\p{L}\d|]*\d[\p{L}\d|]*(?:[\s.-]+[\p{L}\d|]*\d[\p{L}\d|]*)*/gu;
function sinLetrasEnNumeros(texto: string): string {
  return texto.replace(NUMERO_CON_LETRAS, (numero) => {
    const leido = digitosLeidos(numero);
    const digitos = leido.replace(/\D/g, "").length;
    if (digitos < 7 || digitos > 12 || !/\d[\p{L}|]|[\p{L}|]\d/u.test(leido)) return numero;
    return numero.replace(/[\p{L}\d|]/gu, "?");
  });
}

const celularCompleto = (d: string) => (d.length === 9 && d.startsWith("9")) || (d.length === 11 && d.startsWith("569"));
const NUMERO_AL_FINAL = /\+?\d[\d\s.-]*$/;
const NUMERO_AL_COMIENZO = /^\d[\d\s.-]*/;

/** Un celular que ML Kit partió en dos renglones lado a lado («TEL: 569» | «1234 5678», impreso con
 *  espacios anchos o en el borde de una columna): cada pedazo solo no es un teléfono y no votaba
 *  nunca. Se juntan solo si están a la misma altura, uno justo a la derecha del otro, y juntos dan
 *  un celular de 9 u 11 dígitos. Sin cajas (texto pegado, APK anterior), como llegó. */
export function juntarNumerosPartidos<R extends RenglonConCaja>(renglones: R[]): R[] {
  if (!renglones.every(conCaja)) return renglones;
  const salida = [...renglones];
  for (let i = 0; i < salida.length; i++) {
    const a = salida[i];
    const fin = NUMERO_AL_FINAL.exec(a.texto)?.[0].replace(/\D/g, "");
    if (!fin || celularCompleto(fin)) continue;
    const j = salida.findIndex((b, k) => {
      if (k === i || !mismaAltura(a, b)) return false;
      const hueco = b.x - (a.x + a.ancho);
      const inicio = NUMERO_AL_COMIENZO.exec(b.texto)?.[0].replace(/\D/g, "");
      return hueco >= -0.2 * a.alto && hueco <= 2 * a.alto && inicio != null && celularCompleto(fin + inicio);
    });
    if (j < 0) continue;
    const b = salida[j];
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    salida[i] = {
      ...a,
      texto: `${a.texto} ${b.texto}`,
      x,
      y,
      ancho: Math.max(a.x + a.ancho, b.x + b.ancho) - x,
      alto: Math.max(a.y + a.alto, b.y + b.alto) - y,
      ...(a.numeros || b.numeros ? { numeros: [...(a.numeros ?? []), ...(b.numeros ?? [])] } : {}),
    };
    salida.splice(j, 1);
    if (j < i) i--;
  }
  return salida;
}

export type CodigoConCaja = Caja & { valor: string };

/** Cuánto se aleja la etiqueta del centro de su código, en anchos del código: a los lados y hacia
 *  arriba y abajo. Una etiqueta de Starken mide ~1,3 códigos de ancho y ~2 de alto, y el código
 *  va arriba o abajo según el formato. Medir con las etiquetas reales (Diagnóstico). */
export const LADO_ETIQUETA = 0.9;
export const LARGO_ETIQUETA = 2.4;

const centro = (c: Caja) => ({ x: c.x + c.ancho / 2, y: c.y + c.alto / 2 });
const conCaja = (r: Caja) => r.ancho > 0 && r.alto > 0;

/** Con tantas letras y ninguna palabra de etiqueta, el texto junto al código está revuelto (giro). */
const LETRAS_REVUELTAS = 30;

/** Las palabras que dicen que un pedazo de texto es una etiqueta: sin ellas el recorte no se usa. */
const ANCLA = /DEST|TEL|FONO|PAGAR|CONTADO|BULTO|DIRECC|DOMICILIO/;

/** Las cajas de los códigos en el dibujo del texto. Con el texto leído girado (la etiqueta al revés
 *  o de costado), ML Kit da los renglones en el cuadro girado y los códigos en el derecho. A 180° es
 *  el mismo cuadro dado vuelta. A 90° y 270° el sentido del giro no se da por supuesto: se prueban
 *  los dos y vale el que deja cada código junto a su número impreso (los 26 dígitos bajo las barras,
 *  que ML Kit también lee como texto); si ninguno o los dos, no se usan y el texto va entero. Antes,
 *  con cualquier giro se botaban y el texto de la caja vecina votaba por la que se leía (medido con
 *  pruebas/etiqueta-sintetica.mjs, 2026-12-02). `ancho` y `alto`: el cuadro derecho. */
export function cajasEnElTexto(
  cajas: CodigoConCaja[] | undefined,
  giro: number | undefined,
  ancho: number,
  alto: number,
  renglones: RenglonConCaja[] = [],
): CodigoConCaja[] {
  const lista = cajas ?? [];
  if (!giro || lista.length === 0) return lista;
  if (giro === 180) return lista.map((c) => ({ ...c, x: ancho - c.x - c.ancho, y: alto - c.y - c.alto }));
  if (giro !== 90 && giro !== 270) return [];
  // Los dos sentidos posibles de un cuarto de vuelta.
  const horario = lista.map((c) => ({ ...c, x: alto - c.y - c.alto, y: c.x, ancho: c.alto, alto: c.ancho }));
  const antihorario = lista.map((c) => ({ ...c, x: c.y, y: ancho - c.x - c.ancho, ancho: c.alto, alto: c.ancho }));
  const calzan = (giradas: CodigoConCaja[]) => giradas.filter((c) => junto(c, renglones)).length;
  const [h, a] = [calzan(horario), calzan(antihorario)];
  return h > a ? horario : a > h ? antihorario : [];
}

/** ¿El número impreso del código (su OF dentro de un renglón de 20 dígitos o más) está pegado a su
 *  caja: a lo más una vez y media el alto de las barras, y a lo ancho del código? */
function junto(c: CodigoConCaja, renglones: RenglonConCaja[]): boolean {
  const of = c.valor.replace(/\D/g, "").slice(14, 23);
  if (of.length < 9) return false;
  const largo = Math.max(c.ancho, c.alto);
  const corto = Math.min(c.ancho, c.alto);
  return renglones.some((r) => {
    const digitos = r.texto.replace(/\D/g, "");
    if (digitos.length < 20 || !digitos.includes(of)) return false;
    const p = centro(r);
    const q = centro(c);
    return Math.abs(p.x - q.x) <= largo / 2 && Math.abs(p.y - q.y) <= 1.5 * corto + r.alto;
  });
}

/** Los códigos de Starken del cuadro con su caja (una APK anterior no manda cajas: lista vacía). */
export function codigosConCaja(cajas: CodigoConCaja[] | undefined): { codigo: CodigoEtiqueta; caja: Caja }[] {
  const salida: { codigo: CodigoEtiqueta; caja: Caja }[] = [];
  for (const c of cajas ?? []) {
    const [codigo] = codigosEnLaFoto([c.valor]);
    if (codigo && conCaja(c) && !salida.some((s) => s.codigo.of === codigo.of && s.codigo.bulto === codigo.bulto)) salida.push({ codigo, caja: c });
  }
  return salida;
}

/** ¿Cae el renglón en la etiqueta del código? El código acostado (etiqueta girada) cambia los ejes. */
function enLaEtiqueta(r: Caja, codigo: Caja): boolean {
  const c = centro(codigo);
  const p = centro(r);
  const acostado = codigo.alto > codigo.ancho;
  const largo = acostado ? codigo.alto : codigo.ancho;
  const [haciaLado, haciaLargo] = acostado ? [p.y - c.y, p.x - c.x] : [p.x - c.x, p.y - c.y];
  return Math.abs(haciaLado) <= LADO_ETIQUETA * largo && Math.abs(haciaLargo) <= LARGO_ETIQUETA * largo;
}

const distancia2 = (a: Caja, b: Caja) => {
  const p = centro(a);
  const q = centro(b);
  return (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
};

/** Se cruzan en altura al menos la mitad del más bajo: van en el mismo renglón de la etiqueta. */
const mismaAltura = (a: Caja, b: Caja) => Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y) >= 0.5 * Math.min(a.alto, b.alto);

/** REMITENTE y DESTINATARIO lado a lado: se lee una columna entera y después la otra. Sin las dos
 *  cabeceras lado a lado, el orden queda como llegó (las etiquetas de hoy no cambian). */
function porColumnas(renglones: RenglonConCaja[]): RenglonConCaja[] {
  const rem = renglones.find((r) => CLAVES.remitente.test(comparable(r.texto)));
  const des = renglones.find((r) => CLAVES.destinatario.test(comparable(r.texto)));
  if (!rem || !des || rem === des || !mismaAltura(rem, des)) return renglones;
  const [izq, der] = rem.x <= des.x ? [rem, des] : [des, rem];
  if (izq.x + izq.ancho > der.x) return renglones; // Se tocan: no son dos columnas.
  const corte = (izq.x + izq.ancho + der.x) / 2;
  const arriba = Math.min(izq.y, der.y);
  // Las columnas terminan en el primer renglón de abajo que las cruza a las dos.
  const cruza = (r: Caja) => r.x < corte && r.x + r.ancho > corte;
  const fin = Math.min(...renglones.filter((r) => r.y > arriba && cruza(r)).map((r) => r.y), Infinity);
  const dentro = (r: Caja) => r.y >= arriba - 0.5 * izq.alto && r.y < fin && !cruza(r);
  const porY = (a: Caja, b: Caja) => a.y - b.y;
  const antes = renglones.filter((r) => !dentro(r) && r.y < arriba);
  const despues = renglones.filter((r) => !dentro(r) && r.y >= arriba);
  const izquierda = renglones.filter((r) => dentro(r) && centro(r).x < corte).sort(porY);
  const derecha = renglones.filter((r) => dentro(r) && centro(r).x >= corte).sort(porY);
  return [...antes, ...izquierda, ...derecha, ...despues];
}

/** La etiqueta mide al menos lo que sus renglones ya aceptados: un código chico en una etiqueta
 *  ancha (formato Dagoway, F04 de las fotos del dueño, 2026-12-03: la etiqueta mide ~3 códigos de
 *  ancho) dejaba fuera «DESTINATARIO» y el nombre, a 1,2 códigos del centro, con la dirección del
 *  renglón de al lado llegando hasta ahí. Entra lo que está en ese ancho y en el largo de la
 *  etiqueta. Una sola vuelta: lo que entra así no ensancha más (no se pasa a la caja vecina). Un
 *  renglón con una cabecera que el recorte ya tiene (otro «DESTINATARIO», otro «POR PAGAR») es de
 *  otra etiqueta y no entra: un renglón corto de la vecina dentro del recorte la ensanchaba hasta
 *  ella (revisión 2026-12-03). */
function ensanchar(recorte: RenglonConCaja[], candidatos: RenglonConCaja[], codigo: Caja): RenglonConCaja[] {
  if (recorte.length === 0) return recorte;
  const acostado = codigo.alto > codigo.ancho;
  const largo = acostado ? codigo.alto : codigo.ancho;
  const c = centro(codigo);
  const desde = Math.min(...recorte.map((r) => (acostado ? r.y : r.x)));
  const hasta = Math.max(...recorte.map((r) => (acostado ? r.y + r.alto : r.x + r.ancho)));
  const cabeceras = (r: RenglonConCaja) => comparable(r.texto).match(CABECERAS) ?? [];
  const yaTiene = new Set(recorte.flatMap(cabeceras));
  return candidatos.filter((r) => {
    if (recorte.includes(r)) return true;
    const p = centro(r);
    const alLado = acostado ? p.y : p.x;
    const haciaLargo = acostado ? p.x - c.x : p.y - c.y;
    if (!(alLado >= desde && alLado <= hasta && Math.abs(haciaLargo) <= LARGO_ETIQUETA * largo)) return false;
    return !cabeceras(r).some((k) => yaTiene.has(k));
  });
}

/** Las cabeceras que una etiqueta trae una sola vez (ensanchar). */
const CABECERAS = /DESTINATARIO|REMITENTE|POR PAGAR|CONTADO/g;

/** «JUAN PEREZ REF #100001»: la etiqueta WEB pega al nombre la referencia de la tienda (terreno
 *  2026-12-03). Por el «REF» el renglón se tomaba por una clave y el nombre no se leía nunca. Solo
 *  detrás de una palabra: el «Ref 9100001» suelto de la cabecera queda igual. */
const REF_AL_FINAL = /(\p{L})\s+REF\.?\s*#?\s*\d+\s*$/iu;

/** El texto para `leerEtiqueta`. `codigo`: la caja del código de Starken de esta etiqueta;
 *  `otros`: los demás códigos de Starken del cuadro. Las palabras clave largas leídas con una o dos
 *  letras mal salen bien escritas (claves-mal-leidas.ts), antes de ordenar: el orden en dos
 *  columnas busca las cabeceras, y con «JESTINATARIO» dejaba el orden cruzado de ML Kit y salía el
 *  nombre del remitente (revisión 2026-12-03). */
export function textoDeLaEtiqueta(renglones: RenglonConCaja[], opciones: { codigo?: Caja | null; otros?: Caja[] } = {}): string {
  const corregidos = renglones.map((r) => {
    const texto = conClaveBienEscrita(r.texto).replace(REF_AL_FINAL, "$1");
    return texto === r.texto ? r : { ...r, texto };
  });
  return renglonesDeLaEtiqueta(corregidos, opciones).join("\n");
}

function renglonesDeLaEtiqueta(renglones: RenglonConCaja[], { codigo, otros = [] }: { codigo?: Caja | null; otros?: Caja[] }): string[] {
  if (renglones.length === 0) return [];
  if (!renglones.every(conCaja)) return renglones.map((r) => r.texto);
  let suyos = renglones;
  if (codigo && conCaja(codigo)) {
    // Con otro código en el cuadro, el renglón es de la etiqueta más cercana.
    const delCodigo = renglones.filter((r) => otros.every((o) => distancia2(r, codigo) <= distancia2(r, o)));
    const recorte = delCodigo.filter((r) => enLaEtiqueta(r, codigo));
    // Si el recorte se quedó sin ninguna palabra de etiqueta porque casi no tiene texto (el código
    // muy cerca del borde, una medida que no calzó), mejor todo lo suyo que nada. Con texto pero
    // sin ninguna palabra de etiqueta, esta caja está leída con el giro equivocado: lo de afuera
    // es de otra caja y no se usa (2026-12-02: el nombre de la caja de al lado quedaba firme).
    const conAncla = recorte.some((r) => ANCLA.test(comparable(r.texto)));
    const letras = recorte.reduce((n, r) => n + (r.texto.match(/\p{L}/gu)?.length ?? 0), 0);
    suyos = conAncla || letras >= LETRAS_REVUELTAS ? ensanchar(recorte, delCodigo, codigo) : delCodigo;
  }
  return porColumnas(suyos).map((r) => r.texto);
}
