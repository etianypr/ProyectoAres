// La calle que dice la dirección de un pedido, buscada entre los nombres de la red
// (terreno 2026-12-03: «el punto y el final de la ruta quedaron lejos de donde
// realmente era»). Antes cada parada quedaba en el tramo de calle más cercano a su
// punto, sin mirar el nombre: si el punto de Google caía más cerca de la calle de
// atrás o de la que dobla en la esquina, la ruta terminaba ahí. Con esto entrada.ts
// deja la parada en la calle de la dirección cuando pasa cerca.
//
// Todo se calcula en el teléfono, sin consultar a nadie.
import { esPlusCode } from "@/lib/geo/geocoding/codigo";
import { coincidenciaHolgadaPartida, coincidenciaPartida, normalizarConsulta, palabrasDe, partirEscrito } from "@/lib/geo/geocoding/consulta";
import { calleYNumero, separarReferencias } from "@/lib/geo/geocoding/referencias";
import type { Red } from "./grafo";

/**
 * Las calles que nombra una dirección: la de la casa, que es la que va junto al
 * número, y las que cruza («Linderos con Neghme 2480»: el número puede ser de
 * cualquiera de las dos, spec 048). Lo demás es referencia (spec 035) y no cuenta.
 * Un Plus Code no nombra ninguna calle.
 */
export function callesDeLaDireccion(direccion: string | null | undefined): string[] {
  if (!direccion?.trim() || esPlusCode(direccion)) return [];
  const ref = separarReferencias(direccion);
  const casa = calleYNumero(normalizarConsulta(ref.consulta)).calle;
  const todas = [casa, ...ref.cruces.map((c) => normalizarConsulta(c))].map((c) => c.trim());
  // Sin ninguna palabra que distinga (solo «Pasaje» o «Calle»), no hay nada que buscar.
  return [...new Set(todas)].filter((c) => partirEscrito(c).buscadas.length > 0);
}

/** Las palabras de cada nombre de la red y de sus otros nombres, partidas una vez. */
const palabrasPorRed = new WeakMap<Red, string[][][]>();
function palabrasDeNombres(red: Red): string[][][] {
  let palabras = palabrasPorRed.get(red);
  if (!palabras) {
    palabras = red.nombres.map((n) => n.split(";").map(palabrasDe));
    palabrasPorRed.set(red, palabras);
  }
  return palabras;
}

/**
 * Las filas de `red.nombres` que son alguna de esas calles. Se compara igual que al
 * ubicar la dirección (consulta.ts): cada palabra escrita tiene que estar en el
 * nombre, con una o dos letras de tolerancia en las palabras largas. Si así no calza
 * ningún nombre, se acepta la coincidencia holgada (letras mal leídas en la guía,
 * dueño 2026-11-20).
 */
export function nombresDeLasCalles(red: Red, calles: string[]): Set<number> {
  const filas = new Set<number>();
  if (calles.length === 0 || red.nombres.length === 0) return filas;
  const palabras = palabrasDeNombres(red);
  for (const calle of calles) {
    const escrito = partirEscrito(calle);
    const antes = filas.size;
    palabras.forEach((alternativas, fila) => {
      if (alternativas.some((p) => coincidenciaPartida(escrito, p))) filas.add(fila);
    });
    if (filas.size > antes) continue;
    palabras.forEach((alternativas, fila) => {
      if (alternativas.some((p) => coincidenciaHolgadaPartida(escrito, p))) filas.add(fila);
    });
  }
  return filas;
}
