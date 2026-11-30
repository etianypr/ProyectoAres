// ¿El conductor se salió de la línea? (spec 047). Cuando ARES guía, salirse de la
// línea naranja (una calle cortada, otra que le acomoda más) pide trazar de nuevo
// desde el auto con la red propia (red/desde-el-auto.ts). Esto decide CUÁNDO, con
// la lectura cruda del GPS: un punto pegado está sobre la línea por definición.
//
// - Lejos de la línea en dos lecturas seguidas: una sola puede ser el GPS saltando
//   entre edificios.
// - También por el rumbo, con el auto en movimiento (dueño, 2026-11-29: «cuando sales del
//   rumbo el cálculo de la nueva ruta es muy lento»): a más de 15 m yendo hacia otro lado
//   que la línea (se pasó la esquina, tomó otra calle), o al revés de ella aunque vaya
//   encima (salió de la parada para el otro lado). Pasarse una esquina a 30 km/h se
//   notaba a ~50 m (40 m y dos lecturas); así, a ~20–25 m.
// - A lo más un trazado cada 5 s: si el nuevo tampoco calza (el GPS sigue malo), no
//   se traza en cada lectura.
// - Sin ninguna línea (la ruta cambió con «Ahora» o «Dejar como pendiente»), con la
//   primera lectura.
// - Una lectura imprecisa (más de 40 m) no cuenta ni a favor ni en contra.
// - Otra parada empieza de cero.
// Puro.
import { giroEntre } from "./trazado";

/** Más lejos que esto de la línea, el auto va por otra calle (una cuadra en Arica
 *  mide ~100 m; el GPS en la calle yerra ~10-20 m). */
export const METROS_FUERA_DE_LA_LINEA = 40;
const LECTURAS_FUERA = 2;
export const MS_ENTRE_TRAZADOS = 5_000;
const PRECISION_DUDOSA_M = 40;
/** Con el rumbo del auto, más lejos que esto de la línea ya no es el GPS: va por otro lado. */
export const METROS_FUERA_CON_RUMBO = 15;
/** El auto va hacia otro lado que la línea si su rumbo difiere más que esto. */
export const GRADOS_OTRO_CAMINO = 50;
/** Al revés de la línea, aunque vaya encima. */
export const GRADOS_AL_REVES = 110;

export type EstadoDesvio = { clave: string | null; fuera: number; ultimoEn: number | null };

export const SIN_DESVIO: EstadoDesvio = { clave: null, fuera: 0, ultimoEn: null };

export type LecturaDesvio = {
  /** La parada a la que se va. */
  clave: string | null;
  /** Metros de la lectura cruda a la línea; null si no hay línea o queda a más de 90 m. */
  metrosALaLinea: number | null;
  /** true = no hay línea que seguir (no es que el auto se alejó de ella). */
  sinLinea?: boolean;
  precisionM?: number | null;
  ahora: number;
  /** Hacia dónde va el auto, solo en movimiento (rumbo-del-auto.ts, rumboEnMovimiento). */
  rumboAuto?: number | null;
  /** Hacia dónde sigue la línea desde el punto pegado (haciaParada.rumbo). */
  rumboLinea?: number | null;
};

/** ¿Esta lectura dice que el auto va por fuera de la línea? */
function vaPorFuera(l: LecturaDesvio): boolean {
  if (l.sinLinea || l.metrosALaLinea == null || l.metrosALaLinea > METROS_FUERA_DE_LA_LINEA) return true;
  if (l.rumboAuto == null || l.rumboLinea == null) return false;
  const dif = giroEntre(l.rumboAuto, l.rumboLinea);
  return dif > GRADOS_AL_REVES || (l.metrosALaLinea > METROS_FUERA_CON_RUMBO && dif > GRADOS_OTRO_CAMINO);
}

export function hayQueRetrazar(estado: EstadoDesvio, lectura: LecturaDesvio): { retrazar: boolean; estado: EstadoDesvio } {
  const base = estado.clave === lectura.clave ? estado : { ...SIN_DESVIO, clave: lectura.clave };
  if (lectura.clave == null) return { retrazar: false, estado: base };
  if (lectura.precisionM != null && lectura.precisionM > PRECISION_DUDOSA_M) return { retrazar: false, estado: base };
  const fueraAhora = vaPorFuera(lectura);
  if (!fueraAhora) return { retrazar: false, estado: base.fuera === 0 ? base : { ...base, fuera: 0 } };
  const fuera = base.fuera + 1;
  const bastan = lectura.sinLinea ? 1 : LECTURAS_FUERA;
  const descansado = base.ultimoEn == null || lectura.ahora - base.ultimoEn >= MS_ENTRE_TRAZADOS;
  if (fuera >= bastan && descansado) return { retrazar: true, estado: { clave: base.clave, fuera: 0, ultimoEn: lectura.ahora } };
  return { retrazar: false, estado: { ...base, fuera } };
}
