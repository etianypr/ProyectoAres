// La esquina de dos calles de Arica (spec 049; dueño, 2026-11-27: «hay muchas veces que ponen esto
// para hacer referencia de una esquina; debería quedar ubicada esa esquina sin precaución»).
//
// «LINDEROS CON NEGHME» sin número nombra una esquina: si las dos calles se cruzan, la parada es
// ese cruce. Sale de esquinas-arica.ts (OpenStreetMap, generado por scripts/generar-calles.mjs):
// se cruzan o no, sin preguntarle a nadie y sin suponer un punto. Sin red también.
import { distanciaMetros, type Coordenada } from "@/lib/geo/coordenada";
import { callesParecidas } from "./calles";
import { compararCoincidencias, normalizarConsulta } from "./consulta";
import { mismoTipo } from "./lugares";
import { calleYNumero, separarReferencias } from "./referencias";

/** La esquina suroeste del recuadro con que se generó esquinas-arica.ts (generar-calles.mjs). */
const SUR = -18.65;
const OESTE = -70.45;
/** Dos cruces a menos que esto son la misma esquina (una avenida con bandejón): una cuadra. */
const METROS_MISMA_ESQUINA = 300;

type Catalogo = { fila: Map<string, number>; pares: Map<string, Coordenada[]> };

let catalogo: Promise<Catalogo> | null = null;

/** Las filas de un catálogo generado, sin las vacías (el archivo puede venir con CRLF). */
const filas = (texto: string) =>
  texto
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean);

function cargar(): Promise<Catalogo> {
  catalogo ??= Promise.all([import("./calles-arica"), import("./esquinas-arica")])
    .then(([{ CALLES_ARICA }, { ESQUINAS_ARICA }]) => {
      // Cada esquina nombra sus calles por su fila en calles-arica.ts.
      const fila = new Map(filas(CALLES_ARICA).map((f, i) => [f.split("|")[0], i] as const));
      const pares = new Map<string, Coordenada[]>();
      for (const f of filas(ESQUINAS_ARICA)) {
        const [a, b, puntos] = f.split("|");
        pares.set(
          `${a}|${b}`,
          puntos.split(";").map((p) => {
            const [lat, lng] = p.split(",").map(Number);
            return { lat: SUR + lat / 1e5, lng: OESTE + lng / 1e5 };
          }),
        );
      }
      return { fila, pares };
    })
    // Sin conexión la primera vez el archivo no baja: se vuelve a intentar la próxima (como calles.ts).
    .catch(() => {
      catalogo = null;
      return { fila: new Map(), pares: new Map() };
    });
  return catalogo;
}

/** Antes del número, lo que une dos calles. */
const CONECTOR = /\s+(?:con|esq\.?|esquina)\s+/i;

/**
 * Las dos calles de una dirección escrita como esquina, con o sin número: «X con Y», «X con Y 925»,
 * «X 925 esq. Y». null si no nombra exactamente dos calles («entre X y Y» no es una esquina).
 */
export function dosCallesDe(texto: string): [string, string] | null {
  const ref = separarReferencias(texto);
  const letras = (t: string) => t.replace(/[^\p{L}]/gu, "").length >= 3;
  if (ref.cruces.length === 1) {
    const calle = calleYNumero(ref.consulta).calle;
    return letras(calle) && letras(ref.cruces[0]) ? [calle, ref.cruces[0].trim()] : null;
  }
  if (ref.cruces.length > 1 || calleYNumero(ref.consulta).numero) return null;
  const partes = ref.consulta.split(CONECTOR);
  return partes.length === 2 && partes.every(letras) ? [partes[0].trim(), partes[1].trim()] : null;
}

/** Las calles del catálogo que son la escrita: solo las mejores (empatadas con la primera) y del
 *  mismo tipo («Pasaje 1» no es «Calle 1»). */
async function delCatalogo(escrita: string): Promise<string[]> {
  const buscada = normalizarConsulta(escrita);
  const parecidas = (await callesParecidas(buscada, 10)).filter((c) => mismoTipo(buscada, c.nombre));
  return parecidas.filter((c) => compararCoincidencias(c, parecidas[0]) === 0).map((c) => c.nombre);
}

export type Esquina = Coordenada & { calles: [string, string] };

/**
 * Dónde se cruzan dos calles escritas, con su nombre oficial. Una por esquina: los cruces a menos de
 * una cuadra son la misma. [] si no se cruzan o alguna no está en el catálogo.
 */
export async function esquinasDe(calleA: string, calleB: string): Promise<Esquina[]> {
  const [{ fila, pares }, nombresA, nombresB] = await Promise.all([cargar(), delCatalogo(calleA), delCatalogo(calleB)]);
  const esquinas: Esquina[] = [];
  for (const a of nombresA) {
    for (const b of nombresB) {
      const [i, j] = [fila.get(a), fila.get(b)];
      if (i == null || j == null || i === j) continue;
      for (const p of pares.get(i < j ? `${i}|${j}` : `${j}|${i}`) ?? []) {
        if (!esquinas.some((e) => distanciaMetros(e, p) <= METROS_MISMA_ESQUINA)) esquinas.push({ ...p, calles: [a, b] });
      }
    }
  }
  return esquinas;
}
