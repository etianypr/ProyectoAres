// Lo que hace dudar de un pedido (⚠): solo cuando hay algo que decidir (spec 022; dueño,
// 2026-11-27, spec 049). Dos fuentes:
//   · lo que se deduce del pedido: sin punto en el mapa (sin ubicar);
//   · lo guardado en el pedido (`Pedido.problemas`): la calle que existe en varios lugares
//     (calle repetida) o sin número (solo la calle), con sus opciones; la parada lejana y el
//     horario que no alcanza.
// No son ⚠ (spec 049): la etiqueta con otra dirección (se ofrece, `Pedido.direccionEtiqueta`), el
// paquete que no estaba en la guía (se agrega como cualquier pedido) ni «Aproximada» (ya no
// existe: la calle con su número es Ubicada). Tampoco la OF de otro largo ni el pedido sin OF.
// La hoja los muestra primero, con el problema en palabras y no solo con un color.
//
// Recibe solo los campos que mira, sin el tipo `Pedido` del teléfono: así no
// arrastra `local/` a nadie que lo importe.

import type { ResultadoUbicacion } from "@/lib/geo/geocoding";

/** Un lugar posible para una dirección en duda: lo que trajo la búsqueda. Con una calle
 *  repetida (spec 035) trae además su población, su sector y si calzó con la guía (opcionales:
 *  los pedidos guardados antes siguen sirviendo). */
export type OpcionLugar = {
  direccion: string;
  detalle: string | null;
  lat: number;
  lng: number;
  poblacion?: string | null;
  sector?: string;
  calza?: boolean;
  /** Las calles que cruzan ese lugar (hasta 3). */
  cruces?: string[];
};

/** Un ⚠ guardado en el pedido. `revisado` = el conductor dijo «Mantener en ruta»:
 *  sigue anotado, pero ya no pide nada. */
export type ProblemaGuardado =
  | { tipo: "calle_repetida" | "solo_calle"; opciones: OpcionLugar[] }
  | { tipo: "lejana" | "horario"; texto: string; revisado?: boolean };

export type TipoProblema = "sin_ubicar" | ProblemaGuardado["tipo"];

export type ProblemaPedido = {
  tipo: TipoProblema;
  texto: string;
  /** Si se avisa dos paradas antes de llegar (spec 022, US2): los que pueden
   *  hacer perder el viaje. Todos los guardados; el sin ubicar no está en la ruta. */
  avisaAntes: boolean;
};

/** Los ⚠ que hablan del LUGAR: cambiar la dirección o el punto los deja sin
 *  sentido (se vuelven a calcular al rehacer la ruta). */
export const PROBLEMAS_DE_LUGAR: ReadonlySet<ProblemaGuardado["tipo"]> = new Set(["calle_repetida", "solo_calle", "lejana"]);

/** Lo que se lee en las listas, la tarjeta de la parada y el aviso dos paradas antes. El detalle
 *  («está en 3 lugares», con sus poblaciones) se ve al abrir el pedido para elegir
 *  (opciones-lugar.tsx). */
function textoGuardado(p: ProblemaGuardado): string {
  switch (p.tipo) {
    case "calle_repetida":
      return "Calle repetida";
    case "solo_calle":
      return "Solo la calle";
    case "lejana":
    case "horario":
      return p.texto;
  }
}

export function problemasDelPedido(p: {
  lat: number | null;
  lng: number | null;
  problemas?: ProblemaGuardado[];
}): ProblemaPedido[] {
  const problemas: ProblemaPedido[] = [];
  // Primero el que deja al pedido fuera de la ruta: el estado de todo pedido sin punto.
  if (p.lat == null || p.lng == null) problemas.push({ tipo: "sin_ubicar", texto: "Sin ubicar", avisaAntes: false });
  for (const g of p.problemas ?? []) {
    if ("revisado" in g && g.revisado) continue;
    problemas.push({ tipo: g.tipo, texto: textoGuardado(g), avisaAntes: true });
  }
  return problemas;
}

/** Un pedido pendiente con su LUGAR por decidir: sin ubicar, calle repetida o solo la calle.
 *  Spec 050 (dueño, 2026-11-30): estos se resuelven todos en «Cargar guía» antes de seguir;
 *  el reparto ya no muestra ⚠ de dirección. La lejana y el horario no cuentan: nacen al
 *  armar la ruta y se deciden en la propuesta. */
export function lugarPorResolver(p: {
  resultado: string;
  lat: number | null;
  lng: number | null;
  problemas?: ProblemaGuardado[];
}): boolean {
  if (p.resultado !== "pendiente") return false;
  if (p.lat == null || p.lng == null) return true;
  return (p.problemas ?? []).some((g) => g.tipo === "calle_repetida" || g.tipo === "solo_calle");
}

/** Spec 050: con lugares por resolver y sin ruta, la app vuelve a «Cargar guía» en «Listo»
 *  (si se salió de la app a medias). Sale de los datos, no de una pantalla guardada. */
export function vuelveAListo(pedidos: Parameters<typeof lugarPorResolver>[0][], hayRuta: boolean): boolean {
  return !hayRuta && pedidos.some(lugarPorResolver);
}

/** Spec 035, para el aviso dos paradas antes: «Va a Pob. Linderos · Sur; hay 3 lugares más».
 *  La opción es la más cercana al punto con que el pedido entró a la ruta. null si el pedido no
 *  tiene una calle repetida con poblaciones. */
export function lugarSupuesto(p: { lat: number | null; lng: number | null; problemas?: ProblemaGuardado[] }): string | null {
  const g = p.problemas?.find((x) => x.tipo === "calle_repetida");
  if (!g || !("opciones" in g) || p.lat == null || p.lng == null || !g.opciones.some((o) => o.sector)) return null;
  const { lat, lng } = p;
  const cerca = [...g.opciones].sort((a, b) => Math.hypot(a.lat - lat, a.lng - lng) - Math.hypot(b.lat - lat, b.lng - lng))[0];
  const otros = g.opciones.length - 1;
  return `Va a ${cerca.detalle ?? cerca.direccion}; hay ${otros === 1 ? "1 lugar más" : `${otros} lugares más`}`;
}

/** Cuántas opciones se guardan de una dirección en duda: las que se alcanzan a
 *  mirar de una pasada en la pantalla. */
const MAX_OPCIONES = 5;

/** Una dirección que la búsqueda no eligió sola, pero que trae opciones: el
 *  pedido entra a la ruta con la primera y un ⚠ con todas, para elegir después
 *  sin volver a buscar (spec 022, US1; `AGENTS.md`). Sin opciones no hay punto
 *  adonde ir: null. */
export function lugarProvisorio(
  r: Pick<ResultadoUbicacion, "tipo" | "candidatos" | "elegida">,
): { punto: { lat: number; lng: number }; problema: ProblemaGuardado } | null {
  if (r.elegida || (r.tipo !== "ambigua" && r.tipo !== "solo_calle")) return null;
  const opciones: OpcionLugar[] = r.candidatos.slice(0, MAX_OPCIONES).map((c) => ({
    direccion: c.direccion,
    detalle: c.detalle ?? null,
    lat: c.lat,
    lng: c.lng,
    ...(c.sector ? { poblacion: c.poblacion ?? null, sector: c.sector, calza: c.calza ?? false, cruces: c.cruces ?? [] } : {}),
  }));
  if (opciones.length === 0) return null;
  return {
    punto: { lat: opciones[0].lat, lng: opciones[0].lng },
    problema: { tipo: r.tipo === "ambigua" ? "calle_repetida" : "solo_calle", opciones },
  };
}
