// «Tiempo en ruta» del día finalizado (spec 050, D2; dueño, 2026-11-30): desde «Iniciar ruta»
// (`Ruta.inicioReparto`) hasta la última entrega marcada (`Pedido.horaResultado`), con las dos
// horas. Puro: lo usan use-cierre-dia.ts y las pruebas.

type ConResultado = { resultado: string; horaResultado: string | null };

export type TiempoEnRuta = {
  /** ISO de «Iniciar ruta». */
  salida: string;
  /** ISO de la última entrega marcada. */
  ultima: string;
  segundos: number;
};

/** Sin «Iniciar ruta» (se salió sin pasar por la carga) o sin nada cerrado, no hay tiempo que
 *  decir. Cuenta hasta la última entregada; si no se entregó ninguna, hasta la última marcada.
 *  Con la ruta ya cerrada (`cierre`), no pasa de ahí: cambiar un resultado después pone la hora
 *  del cambio y alargaba el tiempo en ruta (revisión 2026-12-01). */
export function tiempoEnRuta(
  inicioReparto: string | null | undefined,
  pedidos: ConResultado[],
  cierre?: string | null,
): TiempoEnRuta | null {
  const desde = inicioReparto ? Date.parse(inicioReparto) : NaN;
  if (!inicioReparto || !Number.isFinite(desde)) return null;
  const horas = (vale: (r: string) => boolean) =>
    pedidos
      .filter((p) => vale(p.resultado) && p.horaResultado)
      .map((p) => Date.parse(p.horaResultado as string))
      .filter(Number.isFinite);
  const entregas = horas((r) => r === "entregado");
  const marcadas = entregas.length > 0 ? entregas : horas((r) => r !== "pendiente");
  if (marcadas.length === 0) return null;
  const tope = cierre ? Date.parse(cierre) : NaN;
  const hasta = Number.isFinite(tope) ? Math.min(Math.max(...marcadas), tope) : Math.max(...marcadas);
  // Una hora anterior a la salida (el reloj del teléfono se corrió) no da un tiempo negativo.
  if (hasta < desde) return null;
  return { salida: inicioReparto, ultima: new Date(hasta).toISOString(), segundos: Math.round((hasta - desde) / 1000) };
}

/** «09:05»: la hora en 24 h, como en el diseño (en es-CL sale «9:05 a. m.»). */
export function horaCorta(iso: string): string {
  return new Intl.DateTimeFormat("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Santiago",
  }).format(new Date(iso));
}
