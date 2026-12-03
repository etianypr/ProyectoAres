// La guía de despacho (spec 005) → líneas OF + destino. Puro.
//
// La guía (app Infologistic de Starken) trae una línea por paquete:
// "OF:275388184 DESTINO:SAN MARCOS 1030 .". Llega como texto: pegado desde
// Google Lens o devuelto por la IA. Sin nombre ni teléfono: esos están solo en
// la etiqueta de cada paquete.

import { sinNumeroRepetido } from "@/lib/geo/geocoding/consulta";
import { corregirLectura } from "@/lib/geo/geocoding/errores-lectura";
import { LARGO_OF, ofValida } from "../paquete";
import type { GuiaIA } from "./esquemas";

export type LineaGuia = {
  /** La OF sin ceros a la izquierda si es válida; si no, los dígitos leídos (y
   *  la línea queda dudosa). */
  of: string;
  destino: string;
  /** Sin OF (ningún dígito) o sin destino: el conductor la revisa antes de
   *  crear. Una OF de otro largo no es dudosa: vale igual, sin ⚠ (dueño, 2026-11-06). */
  dudosa: boolean;
  /** Barrido de la nómina: el número o la dirección no quedaron firmes, y el
   *  conductor la confirma con el papel antes de crear (dueño, 2026-11-11). */
  porConfirmar?: boolean;
  /** El teléfono del receptor tal como lo escribió el conductor al revisar la
   *  línea (lo consultó en Infologistic; dueño, 2026-11-13). Solo vive en el
   *  teléfono: la guía va a la IA sin él (telefono-linea.ts). */
  telefono?: string;
  /** Los bultos de la OF, leídos en la nómina (columna BULTOS; spec 036). Pasan al
   *  pedido. La guía de despacho no los trae: sin ellos la línea cuenta 1. */
  bultos?: number;
  /** El ícono PxP o COD de la lista de Starken salió verde: por pagar (spec 045). El monto no
   *  viene en la lista: lo da la etiqueta, y nunca se supone $0. */
  porPagar?: boolean;
  /** El destino sin número ya se miró y se confirmó así (spec 050, «Destino incompleto»). */
  sinNumeroVisto?: boolean;
};

export type GuiaLeida = {
  folio: string | null;
  /** MONTO NETO de la guía: cada línea vale 1, así que es la cantidad de
   *  paquetes (a confirmar con más guías). null si no se leyó. */
  totalDeclarado: number | null;
  lineas: LineaGuia[];
  /** Lo que el conductor tiene que saber: repetidas unidas, faltantes, dudosas. */
  avisos: string[];
};

/** Basura que trae el destino en la guía: entidades HTML, país, región. */
export function limpiarDestino(texto: string): string {
  let t = texto;
  // "&amp;amp;" puede venir anidado varias veces.
  for (let i = 0; i < 4 && /&amp;/i.test(t); i++) t = t.replace(/&amp;/gi, "&");
  t = t
    .replace(/&/g, " ")
    .replace(/^\s*CHILE\s*,\s*/i, "")
    .replace(/,?\s*XV\s+REGI[OÓ]N\s+DE\s+ARICA(\s+Y(\s+PARINACOTA)?)?\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  // Lo que la cámara lee mal en la nómina («SANTIAG0», «1SLA», «N917DEPTO»; spec 044): el
  // conductor ve la dirección como está en el papel.
  t = corregirLectura(t);
  // "PASAJE LOS PINOS 56 NO. 56": el número repetido sobra.
  t = t.replace(/\s+N[OºÚ°]\.?\s*(\d+)\b/gi, (todo, n: string) =>
    new RegExp(`\\b${n}\\b`).test(t.replace(todo, "")) ? "" : todo,
  );
  // "MARACAIBO 1472 1472": el número repetido es uno solo (consulta.ts).
  t = sinNumeroRepetido(t);
  return t.replace(/[\s.,]+$/, "").trim();
}

/** Texto de la guía (una o varias fotos pegadas una tras otra) → líneas. Las OF
 *  repetidas se juntan: dos fotos de la guía se superponen. */
export function leerGuia(texto: string): GuiaLeida {
  const plano = texto.replace(/\r?\n/g, " ");

  // Cada línea empieza en "OF:" y su destino corre hasta la próxima "OF:" o el
  // pie de la guía.
  const crudas = [
    ...plano.matchAll(
      // "0F:" también: el lector del teléfono suele leer la O como cero. La OF
      // acepta letras (un 0 leído como O): si no, la línea se perdía sin aviso;
      // con letras sale como dudosa para corregirla a mano (spec 033).
      /\b[O0]F\s*:?\s*([\dA-Z\s]{1,16}?)\s*DESTINO\s*:?\s*(.*?)(?=\b[O0]F\s*:|SOLO TRASLADO|Oficio\s+N|SON\s*:|MONTO\s+NETO|$)/gi,
    ),
  ];

  const folio = plano.match(/N[º°]\s*(\d{5,})/)?.[1] ?? plano.match(/FOLIO\s*:?\s*(\d{5,})/i)?.[1] ?? null;
  const neto = plano.match(/MONTO\s+NETO\s*:?\s*(\d+)/i)?.[1];
  return armarGuia(
    crudas.map(([, of, destino]) => ({ of, destino })),
    folio,
    neto != null ? Number(neto) : null,
  );
}

/** Lo que leyó la IA en una o varias fotos de la guía → las mismas reglas que el
 *  texto pegado (destino limpio, OF de 9 dígitos, repetidas, faltantes). */
export function guiaDesdeIA(fotos: GuiaIA[]): GuiaLeida {
  const folio = fotos.find((f) => f.folio)?.folio ?? null;
  const total = fotos.find((f) => f.totalDeclarado != null)?.totalDeclarado ?? null;
  return armarGuia(
    fotos.flatMap((f) => f.lineas),
    folio ? folio.replace(/\D/g, "") || null : null,
    total != null ? Math.round(total) : null,
  );
}

/** ¿La segunda lectura trae alguna OF válida que la primera no tiene? Sirve
 *  para controlar la lectura de la IA con la del teléfono (gratis): si el
 *  teléfono vio una OF que la IA no trajo, la foto se relee con más cuidado.
 *  Solo cuentan las de 9 dígitos: el lector del teléfono suele cortar dígitos,
 *  y una OF corta vista solo por él no paga otra lectura. */
export function faltanEnLaPrimera(primera: GuiaLeida, segunda: GuiaLeida): boolean {
  const leidas = new Set(primera.lineas.map((l) => l.of));
  return segunda.lineas.some((l) => !l.dudosa && l.of.length === LARGO_OF && !leidas.has(l.of));
}

/** Líneas crudas → GuiaLeida, con las OF repetidas juntas y los avisos. */
export function armarGuia(
  crudas: { of: string; destino: string; bultos?: number; porPagar?: boolean; sinNumeroVisto?: boolean }[],
  folio: string | null,
  totalDeclarado: number | null,
): GuiaLeida {
  const avisos: string[] = [];
  const porOf = new Map<string, LineaGuia>();
  let repetidas = 0;
  for (const cruda of crudas) {
    // Una OF con letras no se adivina ni se le quitan las letras (9000O0105 no
    // es 90000105): queda tal cual, dudosa, para que el conductor la corrija con
    // el papel. Un dígito inventado enlazaría otro paquete (spec 033).
    const conLetras = /[A-Z]/i.test(cruda.of);
    const digitos = cruda.of.replace(/\D/g, "");
    const valida = conLetras ? null : ofValida(digitos);
    const of = valida ?? (conLetras ? cruda.of.replace(/\s+/g, "").toUpperCase() : digitos);
    const destino = limpiarDestino(cruda.destino);
    const linea: LineaGuia = {
      of,
      destino,
      dudosa: valida === null || destino === "",
      ...(cruda.bultos != null ? { bultos: cruda.bultos } : {}),
      ...(cruda.porPagar ? { porPagar: true } : {}),
      // «Destino incompleto» ya confirmado no vuelve a pedirse al sumar otra foto (spec 050).
      ...(cruda.sinNumeroVisto ? { sinNumeroVisto: true } : {}),
    };
    const antes = porOf.get(of);
    if (antes) {
      repetidas++;
      // Donde dos fotos se superponen, una puede traer el destino cortado en el
      // borde: queda la mejor lectura, no la primera (spec 017, E11).
      const mejor = (antes.dudosa && !linea.dudosa) || (antes.dudosa === linea.dudosa && linea.destino.length > antes.destino.length);
      // Los bultos de la nómina no se pierden con la otra lectura; manda la más nueva (spec 036).
      const queda = mejor ? linea : antes;
      const bultos = linea.bultos ?? antes.bultos;
      // Por pagar visto en una de las dos lecturas (la lista de Starken) tampoco se pierde.
      const porPagar = linea.porPagar || antes.porPagar;
      const visto = linea.sinNumeroVisto || antes.sinNumeroVisto;
      porOf.set(of, { ...queda, ...(bultos != null ? { bultos } : {}), ...(porPagar ? { porPagar: true } : {}), ...(visto ? { sinNumeroVisto: true } : {}) });
      continue;
    }
    porOf.set(of, linea);
  }
  const lineas = [...porOf.values()];

  if (repetidas > 0) {
    avisos.push(
      repetidas === 1
        ? "Una OF repetida (fotos superpuestas): se dejó una sola vez."
        : `${repetidas} OF repetidas (fotos superpuestas): se dejó cada una una sola vez.`,
    );
  }
  const dudosas = lineas.filter((l) => l.dudosa).length;
  if (dudosas > 0) {
    avisos.push(
      dudosas === 1
        ? "Una línea sin OF o sin destino: revísala."
        : `${dudosas} líneas sin OF o sin destino: revísalas.`,
    );
  }
  // El total de la nómina es de bultos (dueño, 2026-11-16): cada línea cuenta sus bultos, y
  // la que no los trae (la guía de despacho) cuenta 1, como siempre.
  const deNomina = lineas.some((l) => l.bultos != null);
  const leidos = lineas.reduce((s, l) => s + (l.bultos ?? 1), 0);
  if (totalDeclarado != null && totalDeclarado !== leidos) {
    if (deNomina) {
      avisos.push(
        totalDeclarado > leidos
          ? `La nómina indica ${totalDeclarado} bultos y se leyeron ${leidos}: pueden faltar ${totalDeclarado - leidos}.`
          : `La nómina indica ${totalDeclarado} bultos y se leyeron ${leidos}. Revisa que no haya líneas de más.`,
      );
    } else {
      avisos.push(
        totalDeclarado > leidos
          ? `La guía indica ${totalDeclarado} y se leyeron ${leidos}: pueden faltar ${totalDeclarado - leidos}. Revisa si alguna quedó fuera de la foto.`
          : `La guía indica ${totalDeclarado} y se leyeron ${leidos}. Revisa que no haya líneas de más.`,
      );
    }
  }
  if (lineas.length === 0) avisos.push("No se leyó ninguna línea con OF.");

  return { folio, totalDeclarado, lineas, avisos };
}
