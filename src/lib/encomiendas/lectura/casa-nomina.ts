// La misma calle con otro número de casa, al juntar en un encargo las lecturas de una OF de la
// nómina (bloques-nomina.ts: `delMismoBloque` y `revisarParecidas`). Aparte para no pasar de 400
// líneas (A7). Puro.
//
// Con la cámara cerca (un encargo por cuadro), dos casas de un mismo pasaje con OF seguidas nunca
// salían juntas en un cuadro y se juntaban en una (medido con scripts/medir-lectura.mjs,
// 2026-12-01). Pero la OF mal leída de un encargo trae su misma dirección, a veces con el número de
// casa mal leído en algún cuadro: separarla por eso dejaba esa OF mal leída como otro encargo
// (revisión 2026-12-02). Por eso son dos casas solo si ninguna lectura de las dos comparte número.

import { parecidos } from "./etiqueta/votos";

type ConDestinos = { destino: string | null; destinos: Record<string, number> };

/** «21 DE MAYO 1234 .» → la calle «21 DE MAYO» y el número «1234»: el número es el último antes
 *  del « .» que cierra la dirección en la nómina; los dígitos del nombre («18 DE SEPTIEMBRE») son
 *  parte de la calle. Lo que sigue al « .» es el renglón de valores colado («0 CTAC 0»), y su «0»
 *  hacía parecer la misma casa a dos casas de la calle (revisión 2026-12-02). */
function casaDe(t: string): { calle: string; numero: string } | null {
  const direccion = t.split(/\s\.(?=\s|$)/u)[0];
  const m = /^(.*?)\s*(\d+)[^\d]*$/u.exec(direccion.trim());
  const calle = m?.[1]?.replace(/[^\p{L}\d ]/gu, " ").replace(/\s+/g, " ").trim().toUpperCase();
  return m && calle && /\p{L}/u.test(calle) ? { calle, numero: m[2] } : null;
}

/** Cada dirección que se leyó con esta OF, y la elegida (los votos guardan el texto en JSON). Todas:
 *  quedarse solo con las repetidas, o no separar nunca una OF leída pocas veces, se midió y dejaba más
 *  OF mal leídas firmes o perdía encargos con la cámara cerca (revisión 2026-12-02). */
function casas(l: ConDestinos): { calle: string; numero: string }[] {
  const vistas = Object.keys(l.destinos).map((k) => JSON.parse(k) as string);
  const textos = new Set([l.destino, ...vistas]);
  return [...textos].flatMap((t) => {
    const c = t ? casaDe(t) : null;
    return c ? [c] : [];
  });
}

/** ¿Otra casa de la misma calle? Las dos tienen alguna lectura en la misma calle y ninguna lectura
 *  de una tiene un número de casa que tenga alguna de la otra. */
export function otraCasaEnLaMismaCalle(semilla: ConDestinos, lectura: ConDestinos): boolean {
  const deSemilla = casas(semilla);
  const deLectura = casas(lectura);
  const misma = deLectura.filter((c) => deSemilla.some((s) => parecidos(s.calle, c.calle)));
  if (misma.length === 0) return false;
  const numeros = new Set(deSemilla.map((s) => s.numero));
  return !deLectura.some((c) => numeros.has(c.numero));
}

/** La misma calle con otro número de casa (spec 039): en una nómina de una misma zona dos encargos
 *  seguidos suelen ser de la misma calle («AV SANTA MARIA 1239» y «… 2278» se parecen en un 75 %),
 *  y con las dos direcciones firmes eso son dos casas. Una dirección mal leída por un cuadro movido
 *  («Z1 OE HAY0 I2») cambia también las letras: esa no es otra casa. */
export function otraCasa(a: string, b: string): boolean {
  const calle = (t: string) => t.replace(/\d+/g, " ").replace(/[^A-ZÑ ]/gi, "").replace(/\s+/g, " ").trim().toUpperCase();
  const numeros = (t: string) => t.match(/\d+/g)?.join(" ") ?? null;
  const [x, y] = [numeros(a), numeros(b)];
  return x != null && y != null && x !== y && calle(a) !== "" && calle(a) === calle(b);
}
