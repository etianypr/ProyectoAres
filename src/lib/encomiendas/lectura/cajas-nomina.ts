// Los renglones de un cuadro de la cámara con sus cajas → filas de la hoja, los encargos
// para marcarlos sobre la cámara y la confianza de cada dígito (spec 029). Puro. Aparte de
// barrido-nomina.ts, que lo reexporta, para no pasar de 400 líneas (A7).

import { bloquesListaFlete, esIconoVerde } from "./lista-flete";
import { piezasNomina } from "./nomina";
import { LARGO_OF } from "../paquete";

/** Una palabra con 7 dígitos o más y la confianza de ML Kit en cada carácter (APK con
 *  los recuadros de la nómina; antes no viene). */
type NumeroLeido = { texto: string; confianzas: number[] };

/** Un renglón con su caja, como lo da el escáner en vivo (`RenglonVivo`). `iconos`: «PxP» y
 *  «COD» con su color (APK 1.11.0, spec 045). */
export type RenglonCaja = {
  texto: string;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  numeros?: NumeroLeido[];
  iconos?: { texto: string; du: number; dv: number }[];
};

/** Las OF de la lista de Starken cuya tarjeta trae un ícono en verde en este cuadro: por pagar
 *  (spec 045). Vacío sin íconos medidos (una APK anterior, o la boleta de papel). */
export function porPagarDelCuadro(renglones: RenglonCaja[], filas = filasDe(renglones)): Set<string> {
  const verdes = new Set<string>();
  if (!renglones.some((r) => r.iconos?.length)) return verdes;
  for (const b of bloquesListaFlete(filas.map((f) => f.texto))) {
    const deLaTarjeta = filas.slice(b.filaOf, b.hasta + 1).flatMap((f) => f.indices.map((i) => renglones[i]));
    if (deLaTarjeta.some((r) => r.iconos?.some(esIconoVerde))) verdes.add(b.of);
  }
  return verdes;
}

/** Un encargo en el cuadro: su caja (la de todos sus renglones juntos) y la OF que se
 *  leyó en este cuadro. `entero`: se vio de la fila de la OF hasta la dirección; si no,
 *  la caja es solo la fila de la OF, que va entrando a la cámara. La caja empieza en la
 *  fila de la OF; `altoFila` es lo que mide esa fila (con eso se miden las separaciones
 *  entre encargos sin importar a qué distancia está el celular, spec 036). */
export type CajaEncargo = { of: string; x: number; y: number; ancho: number; alto: number; altoFila: number; entero: boolean };

/** Los encargos de un cuadro, para marcarlos sobre la cámara de a uno entero (dueño,
 *  2026-11-11: «si me marcas con rectángulos pequeños no entiendo qué estoy leyendo»). */
export function cajasDelCuadro(renglones: RenglonCaja[], filas = filasDe(renglones)): CajaEncargo[] {
  const caja = (desde: number, hasta: number, of: string, entero: boolean): CajaEncargo => {
    const cajas = filas.slice(desde, hasta + 1).flatMap((f) => f.indices.map((i) => renglones[i]));
    const x = Math.min(...cajas.map((r) => r.x));
    const y = Math.min(...cajas.map((r) => r.y));
    const ancho = Math.max(...cajas.map((r) => r.x + r.ancho)) - x;
    const alto = Math.max(...cajas.map((r) => r.y + r.alto)) - y;
    const altoFila = Math.max(...filas[desde].indices.map((i) => renglones[i].alto));
    return { of, x, y, ancho, alto, altoFila, entero };
  };
  // Las mismas piezas que votan (nomina.ts): un número del encabezado de la nómina no se marca.
  const textos = filas.map((f) => f.texto);
  const { bloques, piezas } = piezasNomina(textos);
  return [
    ...bloques.map((b) => caja(b.filaOf, b.hasta, b.of, true)),
    // Las tarjetas de la lista de Starken en el teléfono (spec 045).
    ...bloquesListaFlete(textos).map((b) => caja(b.filaOf, b.hasta, b.of, true)),
    ...piezas.map((p) => caja(p.filaOf, p.filaOf, p.of, false)),
  ];
}

/** OF → la confianza de cada uno de sus dígitos, de las palabras con números largos
 *  de un cuadro. La OF se arma como en nomina.ts (`ofDeRenglon`): solo los dígitos,
 *  los primeros LARGO_OF (el TOTAL pegado sobra) y sin los ceros a la izquierda. */
export function confianzasDelCuadro(renglones: RenglonCaja[]): Map<string, number[]> {
  const porOf = new Map<string, number[]>();
  for (const r of renglones) {
    for (const n of r.numeros ?? []) {
      // Sin una confianza por carácter (otra cantidad) no se puede alinear: se ignora.
      if (n.confianzas.length !== n.texto.length) continue;
      const digitos = [...n.texto]
        .flatMap((c, i) => (/\d/.test(c) ? [{ c, confianza: n.confianzas[i] }] : []))
        .slice(0, LARGO_OF);
      const desde = digitos.findIndex((d) => d.c !== "0");
      if (desde < 0) continue;
      const of = digitos.slice(desde);
      porOf.set(
        of.map((d) => d.c).join(""),
        of.map((d) => d.confianza),
      );
    }
  }
  return porOf;
}

/** Cuánto está torcido el papel en el cuadro (px que baja por px hacia la derecha). Con el papel
 *  torcido ~6°, el nombre del destinatario (a la derecha de la OF) caía en la fila de «DIRECCION» y
 *  quedaba dentro del destino, que va a los buscadores (medido con scripts/medir-lectura.mjs,
 *  2026-12-01: 38 de 600). ML Kit da cajas rectas, sin el ángulo, pero la caja de un renglón torcido
 *  crece en alto en proporción a su ancho: de ahí sale cuánto. Hacia qué lado, de cuál de los dos
 *  deja más renglones de columnas distintas a la misma altura. La hoja derecha da 0 y se lee como
 *  siempre. */
export function inclinacionDe(renglones: RenglonCaja[]): number {
  if (renglones.length < 4) return 0;
  // alto = letra + cuanto · ancho: la pendiente es la mediana entre pares de anchos bien distintos
  // (Theil–Sen: un título en letra más grande no la tuerce).
  const pendientes: number[] = [];
  for (let i = 0; i < renglones.length; i++) {
    for (let j = i + 1; j < renglones.length; j++) {
      const da = renglones[j].ancho - renglones[i].ancho;
      if (Math.abs(da) >= 100) pendientes.push((renglones[j].alto - renglones[i].alto) / da);
    }
  }
  if (pendientes.length < 3) return 0;
  pendientes.sort((a, b) => a - b);
  const cuanto = Math.min(0.25, pendientes[Math.floor(pendientes.length / 2)]);
  if (cuanto < 0.03) return 0;
  const letras = renglones.map((r) => r.alto - cuanto * r.ancho).sort((a, b) => a - b);
  const letra = Math.max(8, letras[Math.floor(letras.length / 2)]);
  const c = renglones.map((r) => ({ x: r.x + r.ancho / 2, y: r.y + r.alto / 2, izq: r.x, der: r.x + r.ancho }));
  // Hacia qué lado: el que deja más renglones de columnas distintas justo a la misma altura (a un
  // cuarto del alto de la letra). Con más holgura, las filas a distancia pareja dejaban el nombre a
  // la altura de la fila siguiente con el signo equivocado y empataban (revisión 2026-12-02).
  const alineados = (s: number) => {
    let n = 0;
    for (let i = 0; i < c.length; i++) {
      for (let j = i + 1; j < c.length; j++) {
        const a = c[i];
        const b = c[j];
        if (a.izq < b.der && b.izq < a.der) continue;
        if (Math.abs(a.y - s * a.x - (b.y - s * b.x)) <= letra / 4) n++;
      }
    }
    return n;
  };
  const baja = alineados(cuanto);
  const sube = alineados(-cuanto);
  // Uno tiene que ganar claro; si no, se lee derecho.
  return baja >= sube + 2 ? cuanto : sube >= baja + 2 ? -cuanto : 0;
}

/** Los renglones agrupados por fila de la hoja: de arriba abajo y, en cada fila,
 *  de izquierda a derecha. ML Kit puede entregar una tabla por columnas (todas las
 *  OF y después todos los destinos), y así la OF no queda al lado de su destino.
 *  Cada fila dice qué renglones del cuadro la forman (para marcarlos en la cámara). */
export function filasDe(renglones: RenglonCaja[]): { texto: string; indices: number[] }[] {
  const filas: { centro: number; alto: number; indices: number[] }[] = [];
  // Con el papel torcido, cada renglón se mide derecho: su centro sin lo que baja hacia la derecha,
  // y su alto sin lo que creció la caja por estar torcido.
  const s = inclinacionDe(renglones);
  const derecho = (r: RenglonCaja) => ({ centro: r.y + r.alto / 2 - s * (r.x + r.ancho / 2), alto: Math.max(8, r.alto - Math.abs(s) * r.ancho) });
  const orden = renglones.map((r, i) => ({ r, i, ...derecho(r) })).sort((a, b) => a.centro - b.centro);
  for (const { centro, alto, i } of orden) {
    const fila = filas.at(-1);
    if (fila && Math.abs(centro - fila.centro) <= Math.min(fila.alto, alto) / 2) fila.indices.push(i);
    else filas.push({ centro, alto, indices: [i] });
  }
  return filas.map((f) => {
    const indices = f.indices.sort((a, b) => renglones[a].x - renglones[b].x);
    return { texto: indices.map((i) => renglones[i].texto).join(" "), indices };
  });
}

export function textoPorFilas(renglones: RenglonCaja[]): string {
  return filasDe(renglones)
    .map((f) => f.texto)
    .join("\n");
}
