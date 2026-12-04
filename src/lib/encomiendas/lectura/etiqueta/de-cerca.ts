// Lo que el escáner en vivo necesita para seguir leyendo de cerca una etiqueta ya abierta, y para
// no guardar el teléfono del remitente (terreno 2026-12-03: «cuando acerco más la cámara no pasa
// nada»; el dueño pidió todos los arreglos, 2026-12-04). Puro. Va por detrás de `leerEtiqueta`:
// sus formatos están congelados (etiqueta-dorada.test.mjs).
//
//   · De cerca el código de barras sale del cuadro, y sin código el texto solo votaba con la OF
//     exacta detrás de «O.F.» (la WEB y la Lion la imprimen suelta) y por 700 ms: el teléfono no se
//     leía nunca. Un cuadro sin código cuenta para la etiqueta abierta si su texto la ancla: el
//     nombre que ya se leyó con su código, o su OF impresa suelta.
//   · El teléfono del remitente: si en un cuadro se pierde la palabra REMITENTE, su teléfono cae en
//     la zona general y, sin el del destinatario a la vista, quedaba firme como si fuera suyo
//     (simulado: 45 de 800 cajas). El que algún cuadro de esa etiqueta leyó en la zona del
//     remitente, con DESTINATARIO también a la vista (la zona bien cerrada), no vota más por ella.

import { ofValida } from "../../paquete";
import { ofImpresa, ofsDelTexto, telefono, telefonosDeLaZona } from "./campos";
import type { LecturaEtiqueta } from "./index";
import { renglones } from "./normalizar";
import { parecidos } from "./votos";
import { zonas } from "./zonas";

/** Los teléfonos que este texto muestra en la zona del remitente, si también se leyó la del
 *  destinatario: son de quien envía. Sin las dos zonas no se sabe y no se veta nada. */
export function telefonosDelRemitente(texto: string): string[] {
  const lista = renglones(texto);
  const z = zonas(lista);
  if (!z.includes("remitente") || !z.includes("destinatario")) return [];
  return telefonosDeLaZona(lista, z, ofsDelTexto(lista, ofImpresa(lista)), "remitente");
}

/** La lectura sin los teléfonos vetados: se vuelve a decidir el teléfono sin ellos. Así un cuadro
 *  que veía el del destinatario y el del remitente (sin la palabra REMITENTE) vota el bueno, en vez
 *  de quedar en duda. */
export function sinTelefonosVetados(lectura: LecturaEtiqueta, texto: string, vetados: ReadonlySet<string>): LecturaEtiqueta {
  if (vetados.size === 0) return lectura;
  const enDuda = lectura.dudosos.includes("telefono");
  if (!enDuda && !(lectura.telefono && vetados.has(lectura.telefono))) return lectura;
  const lista = renglones(texto);
  const t = telefono(lista, zonas(lista), ofsDelTexto(lista, ofImpresa(lista)), vetados);
  const otros = lectura.dudosos.filter((d) => d !== "telefono");
  return { ...lectura, telefono: t.telefono, dudosos: t.dudoso ? [...otros, "telefono"] : otros };
}

/** Un número suelto en un renglón (con puntos o espacios entre los grupos, sin dígitos pegados). No
 *  cruza renglones: «MINI TKT 1» y la OF de abajo daban un solo número. */
const NUMERO_SUELTO = /(?<![\d.])\d{1,3}(?:[. ]?\d{3}){2,3}(?!\d)|(?<![\d.])\d{6,12}(?!\d)/g;

/** ¿El texto trae impresa la OF de la etiqueta, aunque sea suelta, sin «O.F.» delante? */
export function traeSuOf(texto: string, of: string): boolean {
  for (const m of texto.matchAll(NUMERO_SUELTO)) if (ofValida(m[0].replace(/\s/g, "")) === of) return true;
  return false;
}

/** ¿El texto de un cuadro sin código es de la etiqueta abierta? Lo es si trae su OF impresa (con
 *  «O.F.» o suelta), o si el nombre del destinatario es el que ya lidera los votos de esa etiqueta
 *  (leído con su código). No lo es si trae impresa otra OF: es otra caja. */
export function anclaDeLaEtiqueta(lectura: LecturaEtiqueta | null, texto: string, of: string, nombreLider: string | null): boolean {
  if (!lectura) return false;
  if (lectura.ofImpresa != null) return lectura.ofImpresa === of;
  if (traeSuOf(texto, of)) return true;
  const nombre = lectura.destinatario;
  const letras = (t: string) => t.match(/\p{L}/gu)?.length ?? 0;
  return nombre != null && nombreLider != null && letras(nombreLider) >= 5 && !/\d/.test(nombre) && parecidos(nombre, nombreLider);
}
