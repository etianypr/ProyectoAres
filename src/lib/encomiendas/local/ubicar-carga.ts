// Ubicar los pedidos recién creados desde la guía (spec 005), con salida (spec 033,
// «ubicando-trabado»): sin señal cada dirección esperaba ~20 s y la ventana no se
// podía cerrar (6 pedidos = 3 min 20 s). Ahora:
//   · «Detener ubicación» corta al tiro (la consulta en curso se abandona);
//   · sin red (navigator.onLine) o con 2 seguidas sin respuesta, para solo y lo dice.
// Los pedidos ya están creados: lo que no se ubica queda «Sin ubicar», como siempre.
//
// Spec 038: de a 3 a la vez (VENTANA). Mientras se espera una dirección ya se preguntan las dos
// que siguen, pero cada resultado se procesa EN ORDEN con el mismo código de antes (los fallos
// seguidos, el corte, las calles repetidas y el guardado): lo que se ubica es lo mismo. Con OSM
// adelantado mientras se revisaban las líneas, lo que tarda es Google, y ahí la ventana rinde.

import { hastaAbortar } from "@/lib/comun/hasta-abortar";
import { elegirConLaRuta, ubicarDireccion, type ResultadoUbicacion } from "@/lib/geo/geocoding";
import type { Coordenada } from "@/lib/geo/coordenada";
import { lugarProvisorio } from "@/lib/encomiendas/problemas";
import { fijarCoordenadas, leerPedido, ubicarConDuda } from "./almacen";

export { hastaAbortar };

/** Seguidas sin respuesta de ningún buscador: con esto ya no hay señal. */
export const FALLOS_PARA_PARAR = 2;

/** Direcciones preguntándose a la vez (spec 038). Nominatim sigue de a una en su fila. */
export const VENTANA = 3;

/** Cómo va cada dirección, para la lista «En vivo» de «Ubicando direcciones» (spec 050, V2G9). */
export type EstadoDireccion = "buscando" | "ubicada" | "solo_calle" | "calle_repetida" | "sin_ubicar";

export type AvisoDireccion = { id: string; direccion: string; estado: EstadoDireccion };

type ResumenUbicarCarga = {
  ubicados: number;
  /** Los que quedaron sin punto, en el orden de la guía (con los no intentados). */
  sinUbicar: string[];
  /** Se paró por falta de señal. */
  sinSenal: boolean;
  /** El conductor tocó «Detener ubicación». */
  cortado: boolean;
  /** Los que no se alcanzaron a preguntar (cortada o sin señal): «Listo» los reintenta solo. */
  sinIntentar: string[];
  /** Ubicados con un ⚠ de lugar: solo la calle o una calle repetida. Van a la IA junto con los sin
   *  ubicar (spec 040: también la calle repetida, porque en el lote la IA ve la zona del día). La
   *  calle con su número es Ubicada y no va (spec 049). */
  dudosos: string[];
};

/** Hay red según el navegador. false es seguro; true no garantiza señal. */
export function hayRed(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export async function ubicarCarga(
  pedidos: { id: string; direccion: string }[],
  {
    senal,
    alAvanzar,
    alDireccion,
    ubicar = ubicarDireccion,
    enLinea = hayRed,
    puntosDelDia = [],
    soloSiSigue = false,
  }: {
    /** Los pedidos del día que ya tenían punto: con ellos se sabe qué zona cubre la ruta. */
    puntosDelDia?: Coordenada[];
    senal?: AbortSignal;
    alAvanzar?: (hechos: number, total: number) => void;
    /** Cada dirección al empezar a buscarla y al quedar (spec 050). Solo para la pantalla. */
    alDireccion?: (aviso: AvisoDireccion) => void;
    ubicar?: (direccion: string, senal?: AbortSignal) => Promise<ResultadoUbicacion>;
    enLinea?: () => boolean;
    /** Guardar solo si el pedido sigue sin punto y con la misma dirección: el reintento de
     *  «Listo» corre de fondo y el conductor pudo resolverlo a mano entremedio (revisión
     *  2026-12-01: el punto viejo pisaba la dirección que eligió). */
    soloSiSigue?: boolean;
  } = {},
): Promise<ResumenUbicarCarga> {
  const resumen: ResumenUbicarCarga = { ubicados: 0, sinUbicar: [], sinSenal: false, cortado: false, sinIntentar: [], dudosos: [] };
  let seguidas = 0;
  let i = 0;
  // Una calle repetida se resuelve al final, con todos los puntos de la carga: así se sabe en
  // qué zona anda la ruta (spec 035).
  const repetidas: { id: string; r: ResultadoUbicacion }[] = [];
  const puntos = [...puntosDelDia];
  // Lo que está en vuelo se corta al parar (sin señal o «Dejar de ubicar»), no solo al cortar.
  const enVuelo = new AbortController();
  const cortarEnVuelo = () => enVuelo.abort();
  senal?.addEventListener("abort", cortarEnVuelo, { once: true });
  const lanzadas: (Promise<ResultadoUbicacion | null> | undefined)[] = [];
  /** Un error de ubicar es un «sin respuesta», como antes (y no queda una promesa rechazada suelta). */
  const lanzar = (k: number): Promise<ResultadoUbicacion | null> => {
    try {
      return Promise.resolve(ubicar(pedidos[k].direccion, enVuelo.signal)).catch(() => null);
    } catch {
      return Promise.resolve(null);
    }
  };
  try {
    for (; i < pedidos.length; i++) {
      const p = pedidos[i];
      if (senal?.aborted) {
        resumen.cortado = true;
        break;
      }
      // Se revisa al procesar cada resultado, también los que ya se preguntaron por la ventana.
      if (!enLinea()) {
        resumen.sinSenal = true;
        break;
      }
      alAvanzar?.(i, pedidos.length);
      alDireccion?.({ id: p.id, direccion: p.direccion, estado: "buscando" });
      for (let k = i; k < Math.min(i + VENTANA, pedidos.length); k++) lanzadas[k] ??= lanzar(k);
      const r = await hastaAbortar(lanzadas[i]!, senal);
      lanzadas[i] = undefined;
      if (senal?.aborted) {
        resumen.cortado = true;
        break;
      }
      if (!r || r.sinRespuesta) {
        resumen.sinUbicar.push(p.id);
        alDireccion?.({ id: p.id, direccion: p.direccion, estado: "sin_ubicar" });
        if (++seguidas >= FALLOS_PARA_PARAR) {
          resumen.sinSenal = true;
          i++;
          break;
        }
        continue;
      }
      seguidas = 0;
      if (r.tipo === "ambigua" && r.candidatos.some((c) => c.sector)) {
        repetidas.push({ id: p.id, r });
        continue;
      }
      if (r.elegida) puntos.push(r.elegida);
      const estado = await guardarUbicacion(p, r, resumen, soloSiSigue);
      alDireccion?.({ id: p.id, direccion: p.direccion, estado });
    }
  } finally {
    enVuelo.abort();
    senal?.removeEventListener("abort", cortarEnVuelo);
  }
  // Las repetidas quedan «Buscando…» hasta aquí, que es cuando se resuelven.
  for (const { id, r } of repetidas) {
    const direccion = pedidos.find((p) => p.id === id)?.direccion ?? "";
    const estado = await guardarUbicacion({ id, direccion }, elegirConLaRuta(r, puntos), resumen, soloSiSigue);
    alDireccion?.({ id, direccion, estado });
  }
  resumen.sinIntentar = pedidos.slice(i).map((p) => p.id);
  resumen.sinUbicar.push(...resumen.sinIntentar);
  return resumen;
}

async function guardarUbicacion(
  { id, direccion }: { id: string; direccion: string },
  r: ResultadoUbicacion,
  resumen: ResumenUbicarCarga,
  soloSiSigue: boolean,
): Promise<EstadoDireccion> {
  if (soloSiSigue) {
    const ahora = await leerPedido(id);
    // Ya resuelto (o borrado): no hay nada que guardar ni que volver a intentar.
    if (!ahora || ahora.lat != null || ahora.direccion !== direccion) return "ubicada";
  }
  const provisorio = lugarProvisorio(r);
  if (r.elegida) {
    await fijarCoordenadas([{ id, lat: r.elegida.lat, lng: r.elegida.lng }]);
    resumen.ubicados++;
    return "ubicada";
  } else if (provisorio) {
    // En duda pero con opciones: entra con la primera y ⚠ (spec 022). Va a la IA (spec 040), que en
    // el lote ve la zona del día; lo que no resuelva se elige en «Por resolver».
    await ubicarConDuda([{ id, ...provisorio }]);
    resumen.ubicados++;
    resumen.dudosos.push(id);
    return provisorio.problema.tipo === "calle_repetida" ? "calle_repetida" : "solo_calle";
  }
  resumen.sinUbicar.push(id);
  return "sin_ubicar";
}

/** Las cifras de «Ubicando» (spec 050, V2G9: «✓ 13 ubicadas», «⚠ 1 …»): cuántas quedaron en
 *  cada estado, sin las que se siguen buscando. */
export type CuentaDirecciones = Record<Exclude<EstadoDireccion, "buscando">, number>;

export function contarDirecciones(avisos: Iterable<AvisoDireccion>): CuentaDirecciones {
  const cuenta: CuentaDirecciones = { ubicada: 0, solo_calle: 0, calle_repetida: 0, sin_ubicar: 0 };
  for (const a of avisos) if (a.estado !== "buscando") cuenta[a.estado]++;
  return cuenta;
}
