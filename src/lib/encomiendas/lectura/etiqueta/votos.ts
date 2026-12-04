// Los cuadros de una misma etiqueta en el escáner en vivo (spec 028) → un solo
// resultado. Puro. El dueño: «es más importante que se demore más en procesar y
// que todos los datos importantes estén bien» (2026-11-08).
//
//   · Un dato queda firme cuando sale igual en IGUALES_PARA_FIRME cuadros y gana
//     sin empate. Visto una vez, se muestra pero queda por revisar; empatado, no
//     se muestra (con la plata nunca se adivina).
//   · La OF y el bulto salen solo del código de Starken del cuadro. Qué cuadro
//     cuenta para qué etiqueta lo decide quien llama (use-escaner-vivo.ts): un
//     cuadro con dos códigos de Starken distintos no cuenta (la caja del lado).
//   · El nombre y la dirección salen con pequeñas diferencias en cada cuadro (un
//     punto, una letra, 0 por O): las variantes parecidas son el mismo voto, y se
//     muestra la más parecida a todas (terreno 2026-11-08: si no, nunca quedaban
//     firmes). La OF impresa mal leída ya no bota el cuadro: solo deja de
//     confirmar.

import type { CodigoEtiqueta } from "../codigo-barras";
import type { LecturaEtiqueta } from "./index";

/** Cuántos cuadros tienen que coincidir para que un dato quede firme. */
const IGUALES_PARA_FIRME = 2;
/** Cuántos votos más que el segundo necesita el primero para quedar firme (1: basta con no empatar). */
const VENTAJA_PARA_FIRME = 1;
/** El teléfono necesita dos votos de ventaja (dueño, 2026-12-01): un brillo hacía salir el mismo
 *  dígito mal en los primeros cuadros y 2 contra 1 lo dejaba firme. Medido con
 *  scripts/medir-lectura.mjs en 800 cajas: equivocados 34 → 20, completas 98,5 → 96,8 % (las demás
 *  quedan con el teléfono por revisar). */
const VENTAJA_TELEFONO = 2;

const CAMPOS = ["destinatario", "telefono", "direccion", "porPagar", "montoPorPagar", "bultosTotal", "ofImpresa", "sinMontoImpreso"] as const;
type Campo = (typeof CAMPOS)[number];

export type Votos = {
  of: string;
  bulto: number | null;
  /** Cuadros con el código de esta etiqueta. */
  cuadros: number;
  /** Por campo, cuántas veces salió cada valor (en JSON, para que null no cuente). */
  conteo: Record<Campo, Record<string, number>>;
  /** Teléfonos que algún cuadro de esta etiqueta vio en la zona del remitente (de-cerca.ts): no
   *  votan, y los votos que ya tenían no cuentan. Solo en memoria; nunca van al pedido. */
  vetados?: string[];
};

export type ResultadoVotos = {
  of: string;
  bulto: number | null;
  cuadros: number;
  /** La OF impresa firme coincide con la del código. */
  ofConfirmada: boolean;
  lectura: LecturaEtiqueta;
  /** Nombre, teléfono y pago (con su monto si se cobra) quedaron firmes. */
  listo: boolean;
  /** POR PAGAR firme y «Total Monto O.F.» impreso sin monto, firme, y ningún cuadro leyó un
   *  monto (la Starken temporal, fotos del dueño 2026-11-25): el monto queda por revisar,
   *  pero la etiqueta no espera un monto que no viene. */
  sinMontoImpreso: boolean;
};

function nuevos(codigo: CodigoEtiqueta): Votos {
  return { of: codigo.of, bulto: codigo.bulto, cuadros: 0, conteo: Object.fromEntries(CAMPOS.map((c) => [c, {}])) as Votos["conteo"] };
}

/** Suma un cuadro. Sin código de Starken en el cuadro no hay a qué etiqueta
 *  sumarlo; con otro código, se empieza de cero con esa etiqueta. */
export function sumarCuadro(
  votos: Votos | null,
  codigo: CodigoEtiqueta | null,
  lectura: LecturaEtiqueta | null,
  /** Los teléfonos del remitente que este cuadro mostró (de-cerca.ts). */
  vetar: readonly string[] = [],
): Votos | null {
  if (!codigo) return votos;
  const base = votos && votos.of === codigo.of ? votos : nuevos(codigo);
  const vetados = vetar.some((t) => !base.vetados?.includes(t)) ? [...new Set([...(base.vetados ?? []), ...vetar])] : base.vetados;
  const v: Votos = {
    ...base,
    bulto: base.bulto ?? codigo.bulto,
    cuadros: base.cuadros + 1,
    conteo: Object.fromEntries(CAMPOS.map((c) => [c, { ...base.conteo[c] }])) as Votos["conteo"],
    ...(vetados ? { vetados } : {}),
  };
  if (!lectura) return v;
  for (const campo of CAMPOS) {
    // Un cuadro que vio dos teléfonos distintos no vota teléfono: repetido en dos cuadros, el
    // del remitente o de un adhesivo quedaba firme y la etiqueta «Leída» (revisión 2026-12-01).
    if (campo === "telefono" && lectura.dudosos.includes("telefono")) continue;
    if (campo === "telefono" && lectura.telefono && vetados?.includes(lectura.telefono)) continue;
    // El monto vale solo en un cuadro que leyó POR PAGAR.
    if (campo === "montoPorPagar" && lectura.porPagar !== true) continue;
    const valor = lectura[campo];
    // `sinMontoImpreso` solo viene cuando es true.
    if (valor == null) continue;
    const clave = JSON.stringify(valor);
    v.conteo[campo][clave] = (v.conteo[campo][clave] ?? 0) + 1;
  }
  return v;
}

function elegir(conteo: Record<string, number>, ventaja = VENTAJA_PARA_FIRME): { valor: unknown; firme: boolean } {
  const [primero, segundo] = Object.entries(conteo).sort((a, b) => b[1] - a[1]);
  if (!primero) return { valor: null, firme: false };
  if (segundo && segundo[1] === primero[1]) return { valor: null, firme: false };
  return { valor: JSON.parse(primero[0]), firme: primero[1] >= IGUALES_PARA_FIRME && primero[1] - (segundo?.[1] ?? 0) >= ventaja };
}

/** Los textos ya pasados a `comparable`. El barrido de una nómina de 100 OF compara las
 *  mismas direcciones miles de veces por segundo (spec 036); con un tope, para no crecer
 *  sin fin. */
const COMPARABLES = new Map<string, string>();
const TOPE_COMPARABLES = 5000;

/** Para comparar textos leídos: mayúsculas, solo letras y espacios, y los
 *  cambios típicos de ML Kit (0→O, 1/L→I, 5→S). */
function comparable(texto: string): string {
  const visto = COMPARABLES.get(texto);
  if (visto !== undefined) return visto;
  const valor = texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/0/g, "O")
    .replace(/[1L]/g, "I")
    .replace(/5/g, "S")
    .replace(/[^A-Z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (COMPARABLES.size >= TOPE_COMPARABLES) COMPARABLES.clear();
  COMPARABLES.set(texto, valor);
  return valor;
}

/** Las dos filas de la cuenta, reusadas: es lo que más corre al decidir el barrido de la
 *  nómina (spec 036). La función no se llama a sí misma, así que compartirlas es seguro. */
let filaAnterior = new Int32Array(64);
let filaActual = new Int32Array(64);

/** Cuántos caracteres hay que cambiar, poner o quitar para pasar de `a` a `b`. */
export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  const m = b.length;
  if (filaAnterior.length <= m) {
    filaAnterior = new Int32Array(m + 1);
    filaActual = new Int32Array(m + 1);
  }
  let anterior = filaAnterior;
  let actual = filaActual;
  for (let j = 0; j <= m; j++) anterior[j] = j;
  for (let i = 1; i <= a.length; i++) {
    actual[0] = i;
    const letra = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      actual[j] = Math.min(anterior[j] + 1, actual[j - 1] + 1, anterior[j - 1] + (letra === b.charCodeAt(j - 1) ? 0 : 1));
    }
    const lista = anterior;
    anterior = actual;
    actual = lista;
  }
  return anterior[m];
}

/** ¿La misma palabra leída con alguna diferencia? Hasta un 15 % de letras (`tolerancia`:
 *  el barrido de la nómina usa una más ancha para reconocer la lectura de un cuadro movido). */
export function parecidos(a: string, b: string, tolerancia = 0.15): boolean {
  const x = comparable(a);
  const y = comparable(b);
  const tope = Math.max(1, Math.floor(Math.max(x.length, y.length) * tolerancia));
  // La distancia nunca es menor que la diferencia de largo: así casi nunca se calcula.
  if (Math.abs(x.length - y.length) > tope) return false;
  return distancia(x, y) <= tope;
}

/** Como `elegir`, pero las variantes parecidas suman juntas (nombre, dirección).
 *  Gana el grupo con más votos; se muestra la variante más parecida a todas. */
export function elegirTexto(conteo: Record<string, number>): { valor: unknown; firme: boolean } {
  const variantes = Object.entries(conteo).map(([k, n]) => [JSON.parse(k) as string, n] as const);
  const grupos: { variantes: (readonly [string, number])[]; votos: number }[] = [];
  for (const variante of [...variantes].sort((a, b) => b[1] - a[1])) {
    const grupo = grupos.find((g) => parecidos(g.variantes[0][0], variante[0]));
    if (grupo) {
      grupo.variantes.push(variante);
      grupo.votos += variante[1];
    } else {
      grupos.push({ variantes: [variante], votos: variante[1] });
    }
  }
  const [primero, segundo] = grupos.sort((a, b) => b.votos - a.votos);
  if (!primero || (segundo && segundo.votos === primero.votos)) return { valor: null, firme: false };
  const costo = (v: string) =>
    primero.variantes.reduce((suma, [otra, n]) => suma + n * distancia(comparable(v), comparable(otra)), 0) -
    primero.variantes.find(([x]) => x === v)![1] * 0.5;
  // Cada costo una sola vez, no en cada comparación del orden (spec 036).
  const candidatos = primero.variantes.map(([v]) => v);
  const costos = new Map(candidatos.map((v) => [v, costo(v)]));
  const valor = candidatos.sort((a, b) => costos.get(a)! - costos.get(b)! || b.length - a.length)[0];
  return { valor, firme: primero.votos >= IGUALES_PARA_FIRME && primero.votos - (segundo?.votos ?? 0) >= VENTAJA_PARA_FIRME };
}

/** Cuántos de los tres datos que suenan en el escáner (nombre, teléfono y pago,
 *  con su monto si se cobra) quedaron firmes: un tic por cada uno (spec 028). */
export function datosFirmes(r: ResultadoVotos): number {
  const d = r.lectura.dudosos;
  const pago = !d.includes("pago") && (!d.includes("montoPorPagar") || r.sinMontoImpreso);
  return [!d.includes("destinatario"), !d.includes("telefono"), pago].filter(Boolean).length;
}

export function resultadoVotos(v: Votos): ResultadoVotos {
  // Un teléfono vetado (el del remitente) no cuenta, aunque haya votado antes de saberse.
  const vetados = v.vetados ?? [];
  const telefonos = vetados.length ? Object.fromEntries(Object.entries(v.conteo.telefono).filter(([k]) => !vetados.includes(JSON.parse(k)))) : v.conteo.telefono;
  const conteo = (c: Campo) => (c === "telefono" ? telefonos : v.conteo[c]);
  const e = Object.fromEntries(
    CAMPOS.map((c) => [c, c === "destinatario" || c === "direccion" ? elegirTexto(conteo(c)) : elegir(conteo(c), c === "telefono" ? VENTAJA_TELEFONO : VENTAJA_PARA_FIRME)]),
  ) as Record<Campo, ReturnType<typeof elegir>>;
  const porPagar = e.porPagar.valor as boolean | null;
  const montoPorPagar = porPagar === true ? (e.montoPorPagar.valor as number | null) : null;
  const destinatario = e.destinatario.valor as string | null;

  const dudosos = new Set<string>();
  if (!e.destinatario.firme || !destinatario || /\d/.test(destinatario)) dudosos.add("destinatario");
  if (!e.telefono.firme) dudosos.add("telefono");
  if (!e.direccion.firme) dudosos.add("direccion");
  if (!e.porPagar.firme) dudosos.add("pago");
  if (porPagar === true && !e.montoPorPagar.firme) dudosos.add("montoPorPagar");
  // El total de bultos visto en un solo cuadro no va al pedido: un «001/007» mal leído dejaba
  // 6 cajas fantasma en «Faltan» (revisión 2026-12-01). No frena el «listo».
  if (!e.bultosTotal.firme) dudosos.add("bultosTotal");
  const sinMontoImpreso =
    porPagar === true && e.sinMontoImpreso.firme && e.sinMontoImpreso.valor === true && Object.keys(v.conteo.montoPorPagar).length === 0;

  const lectura: LecturaEtiqueta = {
    ofImpresa: e.ofImpresa.valor as string | null,
    bulto: v.bulto,
    bultosTotal: e.bultosTotal.valor as number | null,
    destinatario,
    telefono: e.telefono.valor as string | null,
    direccion: e.direccion.valor as string | null,
    porPagar,
    montoPorPagar,
    ...(sinMontoImpreso ? { sinMontoImpreso: true as const } : {}),
    dudosos: [...dudosos],
  };
  // Sin monto impreso, el monto sigue por revisar (nunca $0), pero no se espera.
  const imprescindibles = ["destinatario", "telefono", "pago", ...(sinMontoImpreso ? [] : ["montoPorPagar"])];
  return {
    of: v.of,
    bulto: v.bulto,
    cuadros: v.cuadros,
    ofConfirmada: e.ofImpresa.firme && e.ofImpresa.valor === v.of,
    lectura,
    listo: !imprescindibles.some((d) => dudosos.has(d)),
    sinMontoImpreso,
  };
}
