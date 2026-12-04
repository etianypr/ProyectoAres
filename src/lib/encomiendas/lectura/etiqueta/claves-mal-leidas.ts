// Las palabras clave de la etiqueta leídas con una o dos letras mal (F05 de las fotos del dueño,
// 2026-12-03: ML Kit leyó «JESTINATARIO:» y «DIRECCKÓN:», y sin «DESTINATARIO» el nombre y el
// teléfono quedaban sin leer), o impresas cortas («REMIT.», la etiqueta WEB de terreno 2026-12-03).
// Puro.
//
// Va por delante de `leerEtiqueta` (sus formatos están congelados, etiqueta-dorada.test.mjs): solo
// cambia la palabra clave al comienzo del renglón, antes de sus «:», y nunca el valor que sigue.
// Las palabras cortas (TEL, RUT) no: con una letra de distancia hay demasiadas palabras.

import { distancia } from "./votos";
import { comparable } from "./normalizar";

/** Las palabras clave que se reconocen mal escritas, con cuántas letras distintas se aceptan. */
const CLAVES: { clave: string; hasta: number }[] = [
  { clave: "DESTINATARIO", hasta: 2 },
  { clave: "OBSERVACION", hasta: 2 },
  { clave: "REFERENCIA", hasta: 2 },
  { clave: "DIRECCION", hasta: 1 },
  { clave: "REMITENTE", hasta: 1 },
  { clave: "TELEFONO", hasta: 1 },
];

/** Una palabra al comienzo del renglón seguida de «:». */
const AL_COMIENZO = /^(\s*)([\p{L}]{6,})(\s*:)/u;

/** «BULTO» mal leída en la etiqueta «REFERENCIA» (terreno 2026-12-03): «SULTO:» quedaba de nombre
 *  del destinatario, porque en dos columnas sigue a «DESTINATARIO:». Es corta (5 letras), así que
 *  vale solo sola en su renglón y con su «:» o su número («SULTO:», «SULTO 001/001»), a una letra:
 *  «BUSTO» sola puede ser el apellido que siguió en otro renglón. */
const BULTO_SOLO = /^(\s*)(\p{L}{5})(?:\s*:\s*[\d\s/]*|\s+\d[\d\s/]*)$/u;

/** «REMIT.» o «REMIT:», como imprime el remitente la etiqueta WEB (terreno 2026-12-03): sin la clave
 *  entera, su «DIR.» se tomaba por la dirección del destinatario. */
const REMIT_CORTO = /^(\s*)REMIT\s*[.:]+/;

/** El renglón con su palabra clave mal leída escrita bien («JESTINATARIO: ANA» → «DESTINATARIO: ANA»).
 *  Si la palabra ya es una clave, o se parece a dos por igual, queda como está. */
export function conClaveBienEscrita(renglon: string): string {
  const corto = REMIT_CORTO.exec(comparable(renglon));
  if (corto) return `${corto[1]}REMITENTE:${renglon.slice(corto[0].length)}`;
  const bulto = BULTO_SOLO.exec(renglon);
  if (bulto && distancia(comparable(bulto[2]), "BULTO") === 1) {
    return `${bulto[1]}BULTO:${renglon.slice(bulto[1].length + 5).replace(/^\s*:?\s*/, " ")}`.trimEnd();
  }
  const m = AL_COMIENZO.exec(renglon);
  if (!m) return renglon;
  const leida = comparable(m[2]);
  if (CLAVES.some((c) => c.clave === leida)) return renglon;
  const cerca = CLAVES.map((c) => ({ ...c, d: distancia(leida, c.clave) })).filter((c) => c.d <= c.hasta);
  if (cerca.length === 0) return renglon;
  const mejor = Math.min(...cerca.map((c) => c.d));
  const empatadas = cerca.filter((c) => c.d === mejor);
  if (empatadas.length > 1) return renglon;
  return `${m[1]}${empatadas[0].clave}${m[3]}${renglon.slice(m[0].length)}`;
}
