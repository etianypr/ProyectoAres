// La carga del día desde la guía y el escaneo de cada etiqueta (spec 005).
//
// La OF es la llave: une la línea de la guía, el pedido, su parada y la etiqueta.
// La guía trae solo OF y destino; nombre, teléfono y pago llegan al escanear.

import { uuidv7 } from "@/lib/comun/uuid";
import { separarReferencias } from "@/lib/geo/geocoding/referencias";
import { mismaSalvoOchoYCero } from "@/lib/encomiendas/lectura/rango-nomina";
import { STORES, escribir } from "../idb";
import { enFila } from "./fila";
import { leerPedidos, leerRuta, pedidosEnOrden } from "./lecturas";
import { avisoVacio } from "./migrar";
import type { OrigenCarga, Pedido, ReferenciaPaquete } from "./tipos";

/** `telefono`: el que anotó el conductor al revisar la línea (dueño, 2026-11-13),
 *  ya normalizado (lectura/telefono-linea.ts). `bultos`: los de la columna BULTOS de la
 *  nómina (spec 036): «Cargar vehículo» parte sabiendo cuántos trae y la ruta los usa.
 *  `porPagar`: su ícono de la lista de Starken salió verde (spec 045). */
export type LineaParaCrear = { of: string; destino: string; telefono?: string; bultos?: number; porPagar?: boolean };

function notaDeReferencia(destino: string): string | null {
  const { referencia } = separarReferencias(destino);
  return referencia ? `Ref.: ${referencia}` : null;
}

/** Un pedido por línea de la guía, sin ubicar (la ubicación sigue el flujo de
 *  siempre). Una OF que ya está en el día no se duplica: cargar la guía dos
 *  veces, o una foto que se superpone, no crea pedidos de más. */
export function crearDesdeGuia(
  lineas: LineaParaCrear[],
  fecha: string,
  { folio, origen }: { folio: string | null; origen: Extract<OrigenCarga, "guia_ia" | "guia_foto" | "guia_pegada"> },
): Promise<{ creados: Pedido[]; yaEstaban: number }> {
  return enFila(async () => {
    const existentes = new Set((await leerPedidos(fecha)).map((p) => p.of).filter(Boolean));
    const ahora = new Date().toISOString();
    const creados: Pedido[] = [];
    let yaEstaban = 0;
    for (const { of, destino, telefono, bultos, porPagar } of lineas) {
      if (existentes.has(of)) {
        yaEstaban++;
        continue;
      }
      existentes.add(of);
      creados.push({
        id: uuidv7(),
        fecha,
        // Los completa el escaneo de la etiqueta (el teléfono, si no se anotó en la guía).
        nombre: "",
        telefono: telefono ?? "",
        direccion: destino,
        lat: null,
        lng: null,
        // La referencia de la guía (la población, «con calle 5», «frente a…») a la vista en la
        // parada (dueño, 2026-11-15: «en Notas»). La dirección guarda el texto entero igual.
        notas: notaDeReferencia(destino),
        disponibilidad: "pendiente_respuesta",
        bloqueHorarioId: null,
        aviso: avisoVacio(),
        llamada: "pendiente",
        resultado: "pendiente",
        horaLlamada: null,
        horaResultado: null,
        cargadoEn: ahora,
        of,
        referencia: null,
        fotoId: null,
        // Una OF de solo documentos (0 bultos) se escanea igual: queda como sin saber.
        bultos: bultos != null && bultos >= 1 ? bultos : null,
        bultosEscaneados: [],
        // Por pagar desde la lista de Starken (spec 045): el monto lo trae la etiqueta, y nunca
        // se supone $0. Sin la lista, se sabe recién con la etiqueta.
        porPagar: porPagar ? true : null,
        montoPorPagar: null,
        folioGuia: folio,
        origenCarga: origen,
        problemas: [],
      });
    }
    await escribir([STORES.pedidos], ({ guardar }) => {
      for (const p of creados) guardar(STORES.pedidos, p);
    });
    return { creados, yaEstaban };
  });
}

/** Un pedido recién creado que todavía no se tocó: sin ruta, sin bultos, sin
 *  foto, sin llamada y sin resultado. Solo esos se pueden borrar con «Deshacer». */
function sinTocar(p: Pedido, enRuta: Set<string>): boolean {
  return (
    !enRuta.has(p.id) &&
    p.resultado === "pendiente" &&
    p.bultosEscaneados.length === 0 &&
    p.fotoId == null &&
    p.horaLlamada == null &&
    p.horaResultado == null
  );
}

/** «Deshacer esta carga» (spec 033, crear-irrev): borra los pedidos que creó esa
 *  carga de la guía, en una transacción, salvo los que ya se tocaron (están en la
 *  ruta, tienen bultos o resultado): esos quedan. Devuelve cuántos se borraron y
 *  cuántos quedaron. No toca la cola: un pedido sin tocar no tiene actividad. */
/** Los pedidos que nadie tocó todavía (sin etiqueta, resultado, llamada ni foto, y fuera de la ruta):
 *  los que «Borrar pedidos» puede borrar. */
export function sinIniciar(pedidos: Pedido[], idsEnRuta: Set<string>): Pedido[] {
  return pedidos.filter((p) => sinTocar(p, idsEnRuta));
}

/** «Borrar pedidos» (dueño, 2026-11-18: «no existe forma de borrar las OF con sus direcciones para
 *  poder hacer un nuevo escaneo»): lo mismo que «Deshacer esta carga», pero con todos los pedidos del
 *  día y sin depender del resumen de la carga, que se cierra. Los ya iniciados quedan. */
export async function borrarSinIniciar(fecha: string): Promise<{ borrados: number; quedan: number }> {
  const pedidos = await leerPedidos(fecha);
  return deshacerCarga(
    pedidos.map((p) => p.id),
    fecha,
  );
}

export function deshacerCarga(ids: string[], fecha: string): Promise<{ borrados: number; quedan: number }> {
  return enFila(async () => {
    const [ruta, pedidos] = await Promise.all([leerRuta(fecha), leerPedidos(fecha)]);
    const enRuta = new Set(ruta?.orden ?? []);
    const pedir = new Set(ids);
    const deLaCarga = pedidos.filter((p) => pedir.has(p.id));
    const borrar = deLaCarga.filter((p) => sinTocar(p, enRuta));
    if (borrar.length > 0) {
      await escribir([STORES.pedidos], ({ borrar: quitar }) => {
        for (const p of borrar) quitar(STORES.pedidos, p.id);
      });
    }
    return { borrados: borrar.length, quedan: deLaCarga.length - borrar.length };
  });
}

/** Lo que se sabe de una etiqueta escaneada. Solo `of` es obligatorio: sin IA
 *  y sin texto pegado, el código de barras ya alcanza para saber la parada. */
type LecturaParaAplicar = {
  of: string;
  bulto: number | null;
  /** Es un escaneo nuevo (el código leído o la OF escrita) y no un volver a
   *  leer el pedido. Una OF escrita no trae número de bulto: igual suma uno, con
   *  el primer número libre (spec 027). */
  escaneo?: boolean;
  /** El número provisorio que tomó la OF escrita: la etiqueta de esa misma caja
   *  (foto o texto) trae el de verdad en `bulto` y lo reemplaza, sin contar dos. */
  reemplazaBulto?: number | null;
  /** La etiqueta leída trae impresa la misma OF del código: es de ESTE paquete
   *  y lo que dice corrige lo leído antes (spec 017, E4). */
  ofConfirmada?: boolean;
  bultosTotal?: number | null;
  destinatario?: string | null;
  telefono?: string | null;
  direccion?: string | null;
  porPagar?: boolean | null;
  montoPorPagar?: number | null;
  referencia?: ReferenciaPaquete | null;
};

export type ResultadoEscaneo = {
  pedido: Pedido;
  /** Posición en la ruta vigente ("PARADA n de N"); null si no está en la ruta. */
  parada: { n: number; total: number } | null;
  /** La dirección de la etiqueta, si no coincide con la del pedido (FR-014). */
  direccionDistinta: string | null;
  /** El número provisorio que tomó esta OF escrita a mano; null si no hubo. */
  bultoAMano: number | null;
  /** El bulto que sumó esta lectura (null = ninguno) y el total de bultos que
   *  había antes: con eso «−1 bulto» la deshace (spec 033). Solo en memoria. */
  bultoSumado: number | null;
  bultosAntes: number | null;
  /** La OF que tenía el pedido si el código de barras la corrigió (spec 039: la nómina leyó un
   *  «0» donde había un «8»); null si no. */
  ofAntes?: string | null;
};

/** «−1 bulto» vale solo para un bulto sumado de más: la OF escrita a mano, o un
 *  escaneo que subió el total del envío (spec 033, vivo-limites). */
export function sePuedeQuitarBulto(r: ResultadoEscaneo): boolean {
  if (r.bultoSumado == null || r.pedido.resultado !== "pendiente") return false;
  return r.bultoAMano != null || r.pedido.bultosEscaneados.length > (r.bultosAntes ?? 1);
}

/** Los bultos escaneados después de esta lectura (spec 027). El código trae el
 *  número de bulto: uno nuevo suma y la misma etiqueta leída otra vez no (es la
 *  misma caja). La OF escrita no lo trae: cada vez suma uno, con el primer
 *  número libre. */
function contarBulto(antes: number[], l: LecturaParaAplicar): { escaneados: number[]; aMano: number | null } {
  if (l.bulto != null) {
    const base = l.reemplazaBulto != null ? antes.filter((n) => n !== l.reemplazaBulto) : antes;
    return { escaneados: base.includes(l.bulto) ? base : [...base, l.bulto].sort((a, b) => a - b), aMano: null };
  }
  if (!l.escaneo) return { escaneados: antes, aMano: null };
  let libre = 1;
  while (antes.includes(libre)) libre++;
  return { escaneados: [...antes, libre].sort((a, b) => a - b), aMano: libre };
}

const comparable = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/,?\s*ARICA\b.*$/i, "")
    .replace(/[^\w]/g, "")
    .toUpperCase();

/** Los pedidos de la guía cuya etiqueta todavía no se escaneó (spec 005, US5):
 *  si no están en el auto, faltan y hay que avisarle a Starken. Solo los que
 *  siguen por visitar; un pedido cargado a mano no tiene etiqueta que esperar. */
export function sinEtiquetaEscaneada(pedidos: Pedido[]): Pedido[] {
  return pedidos.filter(
    (p) => p.origenCarga.startsWith("guia") && p.bultosEscaneados.length === 0 && p.resultado === "pendiente",
  );
}

/** Paquetes de la guía escaneados sobre el total de los que siguen por visitar:
 *  el contador de "cargar el auto" (terreno 2026-10-27). */
export function avanceCarga(pedidos: Pedido[]): { escaneados: number; total: number } {
  const deLaGuia = pedidos.filter((p) => p.origenCarga.startsWith("guia") && p.resultado === "pendiente");
  return { escaneados: deLaGuia.filter((p) => p.bultosEscaneados.length > 0).length, total: deLaGuia.length };
}

/** Envíos de la guía con algún bulto escaneado pero no todos (spec 022): siguen
 *  en "Faltan" hasta que llegue el que falta. */
export function bultosIncompletos(pedidos: Pedido[]): Pedido[] {
  return pedidos.filter(
    (p) =>
      p.origenCarga.startsWith("guia") &&
      p.resultado === "pendiente" &&
      p.bultos != null &&
      p.bultosEscaneados.length > 0 &&
      p.bultosEscaneados.length < p.bultos,
  );
}

/** Enlaza la etiqueta con su pedido del día por la OF y completa lo que falte.
 *  Lo ya cargado no se pisa, salvo con una etiqueta de OF confirmada (es la
 *  fuente); la dirección distinta no se cambia sola (se avisa). null = la OF
 *  no está en el día. */
export function aplicarLecturaEtiqueta(fecha: string, lectura: LecturaParaAplicar): Promise<ResultadoEscaneo | null> {
  return enFila(async () => {
    const [pedidos, ruta] = await Promise.all([leerPedidos(fecha), leerRuta(fecha)]);
    let pedido = pedidos.find((p) => p.of === lectura.of);
    // Spec 039 (dueño, 2026-11-17): al escanear la nómina el lector ve «0» donde hay un «8». El
    // código de barras es exacto: si su OF no está en el día pero hay UN solo pedido cuya OF es
    // esa salvo «0» y «8», y que todavía no tiene ninguna etiqueta escaneada (otra etiqueta ya lo
    // habría corregido), es ese pedido y se queda con la OF del código. Solo con el código (trae
    // el bulto): una OF escrita a mano puede venir mal escrita.
    let ofAntes: string | null = null;
    if (!pedido && lectura.bulto != null) {
      const parecidos = pedidos.filter((p) => p.of != null && p.bultosEscaneados.length === 0 && mismaSalvoOchoYCero(p.of, lectura.of));
      if (parecidos.length === 1) {
        pedido = parecidos[0];
        ofAntes = pedido.of;
      }
    }
    if (!pedido) return null;

    const { escaneados, aMano } = contarBulto(pedido.bultosEscaneados, lectura);
    // La etiqueta dice otra dirección que la guía: no se cambia sola (FR-014). No es ⚠ (dueño,
    // 2026-11-27, spec 049): se ofrece y queda en el pedido (`direccionEtiqueta`) hasta que el
    // conductor elija. Si ya eligió la de la guía para esa misma dirección, no se vuelve a ofrecer.
    const otra =
      lectura.direccion && comparable(lectura.direccion) !== comparable(pedido.direccion) ? lectura.direccion : null;
    const yaDecidida =
      otra != null &&
      pedido.direccionEtiqueta?.mantenerGuia === true &&
      comparable(pedido.direccionEtiqueta.direccion) === comparable(otra);
    const distinta = yaDecidida ? null : otra;
    const direccionEtiqueta: Pedido["direccionEtiqueta"] =
      lectura.direccion == null ? pedido.direccionEtiqueta : yaDecidida ? pedido.direccionEtiqueta : otra ? { direccion: otra } : undefined;
    const { direccionEtiqueta: _antes, ...sinEtiqueta } = pedido;
    void _antes;
    // El pago, el monto y los bultos siguen la misma regla que el nombre y el
    // teléfono: lo que falta se completa; lo ya cargado solo lo corrige una OF
    // confirmada. Antes cualquier lectura los pisaba, y un «no se cobra» dejaba
    // el monto viejo guardado (es plata del conductor; hueco de lectura-starken).
    const manda = (actual: unknown) => actual == null || lectura.ofConfirmada === true;
    const porPagar = lectura.porPagar != null && manda(pedido.porPagar) ? lectura.porPagar : pedido.porPagar;
    const montoNuevo = lectura.porPagar === true ? lectura.montoPorPagar : null;
    const montoPorPagar = porPagar !== true ? null : (montoNuevo != null && manda(pedido.montoPorPagar) ? montoNuevo : pedido.montoPorPagar) ?? montoNuevo ?? null;
    // Más bultos escaneados que los que se sabían: el envío tiene uno más.
    const conocidos = lectura.bultosTotal != null && manda(pedido.bultos) ? lectura.bultosTotal : pedido.bultos;
    const actualizado: Pedido = {
      ...sinEtiqueta,
      of: ofAntes != null ? lectura.of : pedido.of,
      // El escrito a mano no lo pisa ninguna lectura, ni con la OF confirmada (dueño, 2026-12-01 y 12-03).
      nombre: pedido.nombreAMano ? pedido.nombre : (lectura.ofConfirmada && lectura.destinatario) || pedido.nombre || lectura.destinatario || "",
      telefono: pedido.telefonoAMano ? pedido.telefono : (lectura.ofConfirmada && lectura.telefono) || pedido.telefono || lectura.telefono || "",
      bultos: escaneados.length > (conocidos ?? 1) ? escaneados.length : conocidos,
      bultosEscaneados: escaneados,
      porPagar,
      montoPorPagar,
      referencia: lectura.referencia ?? pedido.referencia,
      ...(direccionEtiqueta ? { direccionEtiqueta } : {}),
    };
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, actualizado));

    const sumado = escaneados.find((n) => !pedido.bultosEscaneados.includes(n)) ?? null;
    return {
      pedido: actualizado,
      parada: paradaDe(ruta, pedidos, pedido.id),
      direccionDistinta: distinta,
      bultoAMano: aMano,
      bultoSumado: sumado,
      bultosAntes: pedido.bultos,
      ofAntes,
    };
  });
}

function paradaDe(ruta: Awaited<ReturnType<typeof leerRuta>>, pedidos: Pedido[], id: string): ResultadoEscaneo["parada"] {
  const enRuta = pedidosEnOrden(ruta, pedidos);
  const indice = enRuta.findIndex((p) => p.id === id);
  return indice >= 0 ? { n: indice + 1, total: enRuta.length } : null;
}

/** «−1 bulto» (spec 033, vivo-limites): deshace el bulto que sumó la última
 *  lectura (ver sePuedeQuitarBulto) y deja el total como estaba antes de ella. No
 *  cambia la regla de la spec 027 (más bultos escaneados suben el total): solo
 *  deshace un error. null = ese bulto ya no está o el pedido ya se cerró. */
export function quitarBulto(fecha: string, r: ResultadoEscaneo): Promise<ResultadoEscaneo | null> {
  return enFila(async () => {
    const [pedidos, ruta] = await Promise.all([leerPedidos(fecha), leerRuta(fecha)]);
    const pedido = pedidos.find((p) => p.id === r.pedido.id);
    const bulto = r.bultoSumado;
    if (!pedido || bulto == null || pedido.resultado !== "pendiente" || !pedido.bultosEscaneados.includes(bulto)) return null;
    const escaneados = pedido.bultosEscaneados.filter((n) => n !== bulto);
    const antes = r.bultosAntes;
    const actualizado: Pedido = {
      ...pedido,
      bultosEscaneados: escaneados,
      bultos: escaneados.length > (antes ?? 1) ? escaneados.length : antes,
    };
    await escribir([STORES.pedidos], ({ guardar }) => guardar(STORES.pedidos, actualizado));
    return { ...r, pedido: actualizado, parada: paradaDe(ruta, pedidos, pedido.id), bultoAMano: null, bultoSumado: null };
  });
}
