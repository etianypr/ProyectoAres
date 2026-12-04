// El texto de una dirección, antes y después de preguntarle a un proveedor:
// limpiarlo para la consulta, partirlo en calle y número, y decidir si el nombre
// de calle que devolvió el proveedor (o el catálogo) es el que se escribió.
//
// Todo es puro y sin red: se prueba con texto y nada más (spec 016).

import { corregirLectura } from "./errores-lectura";

// ----------------------------------------------------------------------------
// Normalizar la dirección ANTES de buscarla
// ----------------------------------------------------------------------------
//
// Lo que se escribe y lo que un geocodificador entiende no son lo mismo. Los
// arreglos, todos medidos contra direcciones reales de la operación:
//
//   1. Las abreviaturas. "Av. Chacabuco" y "Avda Chacabuco" son la misma calle,
//      pero los buscadores las puntúan distinto según cómo vengan escritas.
//   2. El "#" y el "N°" del número. "Chacabuco #500" le hace perder el número a
//      Nominatim, que lo trata como parte del nombre de la calle. Y lo que viene
//      DESPUÉS de "# 406" ("# 406 1") es el depto: se corta ahí.
//   3. Lo que va DESPUÉS del número: "depto 42", "casa B", "block 3", "1085 B",
//      "406-1", "cerro La Cruz", ", Arica". Es información que el conductor
//      necesita para tocar el timbre correcto, pero para el geocodificador es
//      ruido que empuja el resultado a otra cuadra.
//   4. Los ceros a la izquierda de la guía de Starken ("0428", "064"): un
//      buscador busca el "0428" como texto y no encuentra la puerta 428.
//
// OJO con el punto 3: se saca de la CONSULTA, no de la dirección guardada. El
// pedido conserva el texto entero — sin el "depto 42" el conductor llega al
// edificio y no sabe a qué puerta ir.

// OJO CON EL ORDEN DE `\b` Y EL PUNTO, que es donde esto se rompió una vez: el
// límite de palabra va ANTES del punto opcional, no después. Escrito al revés
// (`\bav\.?\b`), "Av." dejaba el punto sin consumir y quedaba "avenida.
// Chacabuco" — una consulta que ningún proveedor resuelve. Pasa porque entre "."
// y " " no hay límite de palabra, así que el motor prefiere no consumir el punto.
const ABREVIATURAS: [RegExp, string][] = [
  [/\bav(?:da|e)?\b\.?/gi, "avenida"],
  [/\bps?je\b\.?/gi, "pasaje"],
  [/\bpob(?:la?)?\b\.?/gi, "población"],
  [/\bvill\b\.?/gi, "villa"],
  [/\bcond\b\.?/gi, "condominio"],
  [/\bcje\b\.?/gi, "callejón"],
  // «CUATRO OTE 916» (la nómina; spec 044). «Pte» no: también es «presidente».
  [/\bote\b\.?/gi, "oriente"],
  // "N°", "Nº", "No." antes de un número: es "acá viene el número".
  [/\bn[°ºo]\.?\s*(?=\d)/gi, ""],
  // El "#" va aparte y SIN `\b`: "#" no es un carácter de palabra, así que entre
  // el espacio anterior y el "#" no hay ningún límite que anclar.
  [/#\s*(?=\d)/g, ""],
];

/** "# 406 1", "N° 406 depto 1": el número marcado es la puerta y lo que sigue,
 *  el depto. Se corta antes de que las abreviaturas borren la marca. */
const NUMERO_MARCADO = /(#|\bn[°º]\.?)\s*(\d+)\b.*$/i;

/** Depto, casa, block: lo que viene después del número y no ayuda a ubicar la
 *  puerta en el mapa. Se corta tras un número ("500 depto 42") o cuando la
 *  palabra va seguida de su número o letra ("… Figueroa edificio 01"); no en
 *  "Pasaje Casa Blanca", que es el nombre de la calle. */
const UNIDAD = String.raw`(?:depto|dpto|dpt|dto|dp|depart(?:amento)?|depa|of(?:icina)?|blk|block|bl|torre|casa|piso|local|km|edif(?:icio)?)`;
/** «913 SEGUNDO PISO»: el ordinal va antes de la unidad (spec 044). */
const ORDINAL = String.raw`(?:primer|segundo|tercer|cuarto|quinto|sexto|\d+(?:er|ro|do|to))`;
const UNIDAD_TRAS_NUMERO = new RegExp(String.raw`(\d)\s*[,-]?\s*(?:${ORDINAL}\s+)?\b${UNIDAD}\b.*$`, "i");
const UNIDAD_CON_CODIGO = new RegExp(String.raw`\s*[,-]?\s*\b${UNIDAD}\b\.?\s*(?:\d|[a-z]{1,2}\b).*$`, "i");

/** ", Arica", "1085 Arica, Chile": la ciudad sobra (la búsqueda ya está acotada
 *  a Arica) y tapa el número del final. "Pasaje Arica" se queda. Lo que sigue a la
 *  ciudad tras el número también sobra: «914 ARICA Des», «915 ARICA ARICA Y
 *  PARINACOTA» (la nómina; spec 044). */
const CIUDAD_TRAS_NUMERO = /(\d)\s*,?\s*\barica\b.*$/i;
const CIUDAD_TRAS_COMA = /\s*,\s*arica\b(?:\s*,?\s*chile)?\s*$/i;

/** Un lugar descrito DESPUÉS del número: "1124 cerro La Cruz", "500 villa X". */
const LUGAR_TRAS_NUMERO =
  /(\d)\s*,?\s*\b(?:sector|cerro|villa|población|pobl?|condominio|conjunto|lote|sitio|parcela|manzana|mza?|interior|int|esquina|esq|entre|frente|altura)\b.*$/i;

/** "1085, Villa X": tras el número, una coma sin otro número es un agregado. */
const COMA_TRAS_NUMERO = /(\d)\s*,[^\d]*$/;

/** "1085 B", "1085B", "406-1", "12/3": la letra o el subnúmero es el depto. */
const LETRA_O_SUBNUMERO = /(\d)\s*(?:[-/]\s*[a-z\d]{1,3}|[a-z])$/i;

/** "Maracaibo 1472 1472" → "Maracaibo 1472": la guía a veces repite el número tal
 *  cual, y con dos números el buscador no da con la casa (terreno 2026-11-09). */
const NUMERO_REPETIDO = /\b(\d+)(?:\s*,?\s+\1\b)+/g;

/** El número de casa repetido seguido queda una vez. Lo usan la consulta y la
 *  limpieza del destino de la guía (lectura/guia.ts). Pura. */
export function sinNumeroRepetido(texto: string): string {
  return texto.replace(NUMERO_REPETIDO, "$1");
}

/** «Nueva Caledonia 910 15»: dos números al final son la casa y el depto, que la nómina
 *  escribe sin «depto» (spec 044). Se queda el primero, salvo que sea parte del nombre
 *  («Pasaje 5 919», «Calle 2 977»). */
const DEPTO_SIN_PALABRA = /^(.*?(\p{L}+)\s+\d{1,6})\s+\d{1,4}$/u;
const NOMBRE_CON_NUMERO = /^(?:pasaje|pje|psje|pj|calle|nueva|block|blk|bloque|torre|sector|villa|poblaci[oó]n)$/i;

/** "0428" → "428". Un cero solo se queda. */
const CEROS_A_LA_IZQUIERDA = /\b0+(?=\d)/g;

/** "S/N" es "sin número": dejarlo hace que el geocodificador busque una calle
 *  llamada "Los Aromos sn". */
const SIN_NUMERO = /\s*\bs\s*\/?\s*n\.?\s*$/i;

/** Prepara el texto para consultarlo. NO es lo que se guarda en el pedido: el
 *  pedido conserva lo que se escribió, con el depto y todo. */
export function normalizarConsulta(texto: string): string {
  let t = sinNumeroRepetido(corregirLectura(texto));
  t = t.replace(NUMERO_MARCADO, "$1 $2");
  for (const [de, a] of ABREVIATURAS) t = t.replace(de, a);
  t = t.replace(CIUDAD_TRAS_NUMERO, "$1").replace(CIUDAD_TRAS_COMA, "");
  t = t.replace(CEROS_A_LA_IZQUIERDA, "");
  t = t.replace(UNIDAD_TRAS_NUMERO, "$1");
  t = t.replace(UNIDAD_CON_CODIGO, (m, desde: number) => (desde > 0 ? "" : m));
  t = t.replace(LUGAR_TRAS_NUMERO, "$1");
  t = t.replace(COMA_TRAS_NUMERO, "$1");
  t = t.replace(LETRA_O_SUBNUMERO, "$1");
  t = t.replace(DEPTO_SIN_PALABRA, (todo, casa: string, palabra: string) => (NOMBRE_CON_NUMERO.test(palabra) ? todo : casa));
  t = t.replace(SIN_NUMERO, "");
  return t.replace(/\s+/g, " ").replace(/^[,\s]+|[,\s]+$/g, "").trim();
}

// ----------------------------------------------------------------------------
// ¿La dirección dice que la casa está en un condominio?
// ----------------------------------------------------------------------------
//
// Dueño, 2026-12-03: sí, si trae una casa o un departamento numerado, o si dice
// que es un condominio. Con eso basta que la calle interna del condominio quede
// hasta 20 m más lejos que la pública (sin eso, 2 m) para que la parada se entregue
// en su entrada (geo/red/entrada.ts). Se mira el texto completo del pedido, no la
// consulta, que ya no trae el depto.

/** La palabra de la unidad con su número o su letra: «depto 304», «casa B»,
 *  «block 3», «torre A2». No calza con «Pasaje Casa Blanca»: después de «casa» no
 *  viene un número ni una letra sola. */
const UNIDAD_NUMERADA =
  /\b(?:depto|dpto|dpt|dto|dp|depart(?:amento)?|depa|casa|blk|block|bloque|bl|torre|edif(?:icio)?)\b\.?\s*(?:n[°º]\.?\s*)?(\d+|[a-z]\d*)\b/gi;
/** «Condominio Parque Surire», «Cond. Los Pinos». */
const DICE_CONDOMINIO = /\bcond(?:ominio)?\b/i;

/** ¿La dirección dice que la casa está en un condominio? Sí, si dice «condominio» o
 *  «cond.», si trae la casa o el depto con su número o su letra («depto 304»,
 *  «casa B») o si termina en dos números («Nueva Caledonia 910 15»). No consulta
 *  nada fuera del teléfono. */
export function esDireccionDeCondominio(direccion: string | null | undefined): boolean {
  if (!direccion) return false;
  if (DICE_CONDOMINIO.test(direccion)) return true;
  const numeros = sinNumeroRepetido(direccion).match(/\d+/g)?.length ?? 0;
  for (const [, codigo] of direccion.matchAll(UNIDAD_NUMERADA)) {
    // Con letra («casa B») es una unidad. Con número, solo si la dirección trae otro
    // número: en «Pasaje Torre 1234» el único número es el de la casa, y «Torre» es
    // parte del nombre de la calle.
    if (/^[a-z]/i.test(codigo) || numeros > 1) return true;
  }
  // «Nueva Caledonia 910 15»: dos números al final son la casa y el depto, como los
  // escribe la guía (spec 044). No en «Calle 2 977», donde el 2 es parte del nombre,
  // ni en «Maracaibo 1472 1472», donde la guía repitió el número de la casa.
  const sinCiudad = sinNumeroRepetido(direccion).replace(CIUDAD_TRAS_NUMERO, "$1").replace(CIUDAD_TRAS_COMA, "").trim();
  const dosNumeros = DEPTO_SIN_PALABRA.exec(sinCiudad);
  return dosNumeros != null && !NOMBRE_CON_NUMERO.test(dosNumeros[2]);
}

/** Minúsculas, sin tildes y con los espacios colapsados. La "ñ" queda "n": en
 *  la guía llega igual ("MUNOZ"). */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // tildes
    .replace(/\s+/g, " ")
    .trim();
}

/** Las palabras de un texto, sin tildes y sin puntuación. */
export function palabrasDe(texto: string): string[] {
  return normalizar(texto)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Parte "Avenida Linderos Poniente 3536" en calle y número. null cuando el
 *  texto no termina en un número: ahí no hay ninguna puerta que buscar. */
export function partirCalleYNumero(texto: string): { calle: string; numero: string } | null {
  // El `[^\d\s]` obliga a que la calle termine en algo que no sea un dígito: sin
  // eso, "21 de Mayo 500" se partía como calle "21 de" y número "Mayo 500".
  const m = /^(.*[^\d\s])\s+(\d{1,6})$/.exec(texto.trim());
  return m ? { calle: m[1].trim(), numero: m[2] } : null;
}

/** Lo que se le pidió al proveedor, sin el número: contra esto se revisa la
 *  calle que devuelve. */
export function calleDeLaConsulta(consulta: string): string {
  return partirCalleYNumero(consulta)?.calle ?? consulta;
}

// ----------------------------------------------------------------------------
// ¿Es esta la calle que se escribió?
// ----------------------------------------------------------------------------

/** Palabras que no distinguen una calle de otra: si lo único que coincide es
 *  "avenida" o "los", no coincidió nada.
 *
 *  OJO con lo que NO está en esta lista. "poniente", "oriente", "norte" y "sur"
 *  SÍ distinguen —son justamente lo que separa Linderos Poniente de Linderos
 *  Oriente—, así que escribir "Linderos Poniente" tiene que dejar la otra
 *  afuera. "San" y "Santa" tampoco están: San Marcos y Marcos Sanhueza son dos
 *  calles distintas de Arica. */
const PALABRAS_GENERICAS = new Set([
  "avenida", "av", "calle", "pasaje", "pje", "psje", "callejon", "camino", "poblacion",
  "villa", "condominio", "sector", "el", "la", "los", "las", "de", "del", "y",
]);

/** Grados y cargos que el nombre oficial trae y la gente omite o abrevia: la
 *  guía dice "Humberto Arellano" y la calle es "Avenida Diputado Humberto
 *  Arellano Figueroa". No hace falta escribirlos; escritos, ordenan. */
const TITULOS = new Set([
  "capitan", "cap", "general", "gral", "diputado", "dip", "senador", "sen", "regidor",
  "doctor", "dr", "presidente", "pdte", "comandante", "cmdte", "coronel", "cnel",
  "teniente", "tte", "sargento", "sgto", "almirante", "alm", "profesor", "prof",
  "obispo", "monsenor", "mons", "padre", "intendente", "alcalde", "ingeniero", "ing",
  "cabo", "soldado", "marinero", "piloto", "heroe", "heroes",
]);

const esRelleno = (p: string) => PALABRAS_GENERICAS.has(p) || TITULOS.has(p);

/** Cuánto hubo que estirar para que la calle sea la escrita. */
export type Coincidencia = {
  /** Letras corregidas en total ("muniz" → "munoz" es 1). */
  ediciones: number;
  /** Grados escritos que la calle no tiene ("Capitán Ávalos" vs "Pasaje Ávalos"). */
  faltantes: number;
  /** Palabras de la calle que no se escribieron ("Gandolfo" en "Santiago Arata"). */
  sobrantes: number;
};

/** Lo escrito, ya partido: las palabras que distinguen y, aparte, los grados. Se
 *  parte una sola vez por consulta y no una por cada nombre del catálogo (spec
 *  038: callesParecidas lo compara con ~1.600 nombres). */
type EscritoPartido = { buscadas: string[]; titulos: string[] };

export function partirEscrito(escrito: string): EscritoPartido {
  const escritas = palabrasDe(escrito).filter(
    // Una letra suelta (una inicial) no distingue; un número sí: "Pasaje 1 Norte".
    (p) => (p.length > 1 || /\d/.test(p)) && !PALABRAS_GENERICAS.has(p),
  );
  return { buscadas: escritas.filter((p) => !TITULOS.has(p)), titulos: escritas.filter((p) => TITULOS.has(p)) };
}

/** ¿Es esta calle la que se escribió? Lo es cuando CADA palabra que distingue
 *  lo escrito está en el nombre de la calle, entera o con una letra cambiada
 *  (dos, si la palabra es larga). null si no.
 *
 *  Se exige "cada" y no "alguna" para que escribir más sea siempre acotar más:
 *  "Linderos" acepta las dos avenidas, "Linderos Poniente" solo una. Y la
 *  corrección tiene tope por largo para que no se cuelen calles distintas: una
 *  palabra de menos de cinco letras va exacta, y un número siempre. */
export function coincidenciaCalle(escrito: string, nombreCalle: string): Coincidencia | null {
  return coincidenciaPartida(partirEscrito(escrito), palabrasDe(nombreCalle));
}

/** coincidenciaCalle con lo escrito y el nombre ya partidos en palabras (palabrasDe):
 *  el catálogo los parte una vez (spec 038). Mismo resultado. */
export function coincidenciaPartida(escrito: EscritoPartido, enLaCalle: string[]): Coincidencia | null {
  if (escrito.buscadas.length === 0) return null;
  const estricta = coincidir(escrito, enLaCalle, 0);
  if (estricta) return estricta;
  // Una letra mal leída en una palabra de cuatro («DLAZ» por «Díaz», «RAUY» por «Raúl»; spec
  // 044) se acepta solo si otras dos palabras calzan tal cual: «Jose … Gana», «… Pey Casado».
  // Sola («Lebo»), una palabra corta sigue exacta.
  const exactas = escrito.buscadas.filter((p) => enLaCalle.includes(p)).length;
  return exactas >= 2 ? coincidir(escrito, enLaCalle, 1) : null;
}

/** Lo más que puede corregir, sumando todas las palabras, la coincidencia holgada. */
const MAX_EDICIONES_HOLGADA = 3;

/** La coincidencia holgada (dueño, 2026-11-20: «muchas palabras son iguales excepto…»): solo
 *  cuando la estricta no calza. Cada palabra puede traer hasta un cuarto de sus letras cambiadas
 *  («ORIZOMBO» por «Orozimbo»: dos de ocho), con MAX_EDICIONES_HOLGADA en total, y la mitad o más
 *  de las palabras (dos como mínimo) tiene que calzar con la estricta. Norte, sur, oriente y
 *  poniente van siempre con la estricta: separan calles. Quien la usa le pide a Google la puerta
 *  con ese número en esa calle: no decide sola. */
export function coincidenciaHolgada(escrito: string, nombreCalle: string): Coincidencia | null {
  return coincidenciaHolgadaPartida(partirEscrito(escrito), palabrasDe(nombreCalle));
}

export function coincidenciaHolgadaPartida(escrito: EscritoPartido, enLaCalle: string[]): Coincidencia | null {
  const { buscadas } = escrito;
  if (buscadas.length < 2) return null;
  const firmes = buscadas.filter((p) => enLaCalle.some((q) => parecido(p, q, 1) !== null)).length;
  if (2 * firmes < buscadas.length) return null;
  const c = coincidir(escrito, enLaCalle, 1, true);
  return c && c.ediciones <= MAX_EDICIONES_HOLGADA ? c : null;
}

/** La estricta o, si no, la holgada. */
export function esLaCalleParecida(escrito: string, nombreCalle: string): boolean {
  return esLaCalleEscrita(escrito, nombreCalle) || coincidenciaHolgada(escrito, nombreCalle) !== null;
}

/** `holgura`: letras que se aceptan corregir en una palabra de cuatro; `ancho`: la holgada. */
function coincidir({ buscadas, titulos }: EscritoPartido, enLaCalle: string[], holgura: number, ancho = false): Coincidencia | null {
  const usadas = new Set<number>();
  const buscar = (p: string): number | null => {
    let mejor = -1;
    let costo = Infinity;
    enLaCalle.forEach((q, i) => {
      if (usadas.has(i)) return;
      const d = parecido(p, q, holgura, ancho);
      if (d !== null && d < costo) [mejor, costo] = [i, d];
    });
    if (mejor < 0) return null;
    usadas.add(mejor);
    return costo;
  };

  let ediciones = 0;
  for (const p of buscadas) {
    const costo = buscar(p);
    if (costo === null) return null;
    ediciones += costo;
  }
  let faltantes = 0;
  for (const t of titulos) {
    if (buscar(t) === null) faltantes++;
  }
  const sobrantes = enLaCalle.filter((q, i) => !usadas.has(i) && !esRelleno(q)).length;
  return { ediciones, faltantes, sobrantes };
}

export function esLaCalleEscrita(escrito: string, nombreCalle: string): boolean {
  return coincidenciaCalle(escrito, nombreCalle) !== null;
}

/** Para ordenar: menos letras corregidas primero, después menos grados que no
 *  calzan y después menos palabras de más. */
export function compararCoincidencias(a: Coincidencia, b: Coincidencia): number {
  return a.ediciones - b.ediciones || a.faltantes - b.faltantes || a.sobrantes - b.sobrantes;
}

/** Separan calles que se llaman igual: nunca se corrigen con la holgada. */
const CARDINALES = new Set(["norte", "sur", "oriente", "poniente", "este", "oeste"]);

/** null si no son la misma palabra; si no, cuántas letras hubo que corregir. `ancho`: hasta un
 *  cuarto de sus letras (la coincidencia holgada). */
function parecido(a: string, b: string, holgura = 0, ancho = false): number | null {
  if (a === b) return 0;
  if (/\d/.test(a) || /\d/.test(b)) return null;
  const corta = Math.min(a.length, b.length);
  const estricto = corta >= 9 ? 2 : corta >= 5 ? 1 : corta === 4 ? holgura : 0;
  const tope = ancho && !CARDINALES.has(a) && !CARDINALES.has(b) ? Math.max(estricto, Math.floor(corta / 4)) : estricto;
  if (tope === 0 || Math.abs(a.length - b.length) > tope) return null;
  const d = distanciaEdicion(a, b);
  return d <= tope ? d : null;
}

// Las tres filas de la tabla (i-2, i-1 e i), reutilizadas entre llamadas: la de
// antes armaba la matriz entera con arreglos por cada par de palabras, y
// callesParecidas hace miles por consulta (spec 038: 7,5 → ~0,7 ms). Crecen solas
// si llega una palabra más larga.
let filaDosAntes = new Int32Array(64);
let filaAntes = new Int32Array(64);
let filaActual = new Int32Array(64);

/** Damerau-Levenshtein (con transposición de dos letras vecinas: "witnig"). */
export function distanciaEdicion(a: string, b: string): number {
  const n = b.length;
  if (filaActual.length <= n) {
    filaDosAntes = new Int32Array(2 * (n + 1));
    filaAntes = new Int32Array(2 * (n + 1));
    filaActual = new Int32Array(2 * (n + 1));
  }
  let dosAntes = filaDosAntes;
  let antes = filaAntes;
  let actual = filaActual;
  for (let j = 0; j <= n; j++) antes[j] = j;
  for (let i = 1; i <= a.length; i++) {
    actual[0] = i;
    const ai = a.charCodeAt(i - 1);
    const aPrevia = i > 1 ? a.charCodeAt(i - 2) : -1;
    for (let j = 1; j <= n; j++) {
      const bj = b.charCodeAt(j - 1);
      let d = Math.min(antes[j] + 1, actual[j - 1] + 1, antes[j - 1] + (ai === bj ? 0 : 1));
      if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && aPrevia === bj) d = Math.min(d, dosAntes[j - 2] + 1);
      actual[j] = d;
    }
    const libre = dosAntes;
    dosAntes = antes;
    antes = actual;
    actual = libre;
  }
  return antes[n];
}
