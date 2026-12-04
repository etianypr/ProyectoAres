// Los metros por calle entre dos puntos sueltos, con la red propia (spec 031). Son
// para las cuentas que se hacen en el acto, sin esperar una consulta (sumar un
// pedido, invertir el orden), que antes solo tenían lo que hubiera quedado en
// memoria de la matriz de ORS. Como esa matriz, no mira hacia dónde apunta el auto
// (el rumbo): sale en cualquier sentido.
import { arcoValido, redCargada, type Red } from "./grafo";
import { buscar, crearBusqueda, llegada, salidasDe, type Busqueda } from "./caminos";
import { claveDeEntrega, entregaEn, type PuntoDeEntrega } from "./entrada";

const medidas = new Map<string, number | null>();
let mesa: { red: Red; busqueda: Busqueda } | null = null;

/** Cómo va cada punto en la clave de `medidas`: lo mismo con que entrada.ts recuerda
 *  dónde se entrega (el punto, si la dirección dice condominio y las calles que
 *  nombra), porque eso cambia de dónde a dónde se mide. */
const clave = claveDeEntrega;

/** Metros por calle de `a` a `b`. null si no hay camino, si un punto no tiene calle
 *  cerca o si la red todavía no está en memoria (no espera a que cargue). */
export function metrosPorLaRed(a: PuntoDeEntrega, b: PuntoDeEntrega): number | null {
  const red = redCargada();
  if (!red) return null;
  const par = `${clave(a)}>${clave(b)}`;
  const sabida = medidas.get(par);
  if (sabida !== undefined) return sabida;
  if (mesa?.red !== red) mesa = { red, busqueda: crearBusqueda(red) };
  // De donde se entrega `a` a donde se entrega `b`: en un condominio, en la calle
  // pública justo en su entrada; si no, en la calle más cercana (entrada.ts).
  const desde = entregaEn(red, a);
  const hasta = entregaEn(red, b);
  let metros: number | null = null;
  if (desde && hasta) {
    const arcos = ([0, 1] as const).filter((s) => arcoValido(red, 2 * hasta.arista + s)).map((s) => 2 * hasta.arista + s);
    buscar(mesa.busqueda, salidasDe(red, desde.arista, desde.fraccion, null), {}, arcos);
    let mejor = Infinity;
    for (const arco of arcos) {
      const l = llegada(mesa.busqueda, arco, arco & 1 ? 1 - hasta.fraccion : hasta.fraccion);
      if (l && l.peso < mejor) {
        mejor = l.peso;
        metros = l.metros;
      }
    }
  }
  medidas.set(par, metros);
  return metros;
}

/** Olvida lo medido (al cerrar el día: son puntos de destinatarios). */
export function olvidarMedidas(): void {
  medidas.clear();
}
