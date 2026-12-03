// Buscar un pedido del día por su OF o su dirección (dueño, 2026-12-01: «preferiría un buscador
// por dirección o OF y que si no se encuentra se pueda añadir ese pedido»). Reemplaza a
// `buscarPorOf` (spec 003, US3), que solo miraba la OF de los pendientes. Puro, sin red: corre
// en el teléfono con lo guardado del día.
//
// Busca entre TODOS los pedidos del día, también los ya entregados: si no, uno entregado no
// salía y el conductor lo volvía a agregar.

import { normalizar, palabrasDe } from "@/lib/geo/geocoding/consulta";

/** Con menos casi todo coincide: la búsqueda no sirve. */
export const MIN_CARACTERES_BUSQUEDA = 3;

type Buscable = { of: string | null; direccion: string };

export type Encontrado<P> = { pedido: P; por: "of" | "direccion" };

/** Solo dígitos (con espacios, puntos o guiones): se busca como OF, y también como número de casa. */
export function esBusquedaDeOf(texto: string): boolean {
  return /^[\d\s.-]+$/.test(texto.trim()) && /\d/.test(texto);
}

/** Los pedidos que calzan: primero los de OF (que termina en los dígitos escritos), después los
 *  de dirección (que contiene cada palabra escrita, sin tildes ni mayúsculas). Sin repetir. */
export function buscarPedidos<P extends Buscable>(pedidos: P[], texto: string): Encontrado<P>[] {
  const consulta = texto.trim();
  if (consulta.length < MIN_CARACTERES_BUSQUEDA) return [];
  const encontrados: Encontrado<P>[] = [];

  if (esBusquedaDeOf(consulta)) {
    const digitos = consulta.replace(/\D/g, "");
    if (digitos.length >= MIN_CARACTERES_BUSQUEDA) {
      for (const p of pedidos) if (p.of != null && p.of.endsWith(digitos)) encontrados.push({ pedido: p, por: "of" });
    }
  }

  const palabras = palabrasDe(consulta);
  if (palabras.length > 0) {
    const yaEstan = new Set(encontrados.map((e) => e.pedido));
    for (const p of pedidos) {
      if (yaEstan.has(p)) continue;
      const direccion = normalizar(p.direccion);
      if (palabras.every((palabra) => direccion.includes(palabra))) encontrados.push({ pedido: p, por: "direccion" });
    }
  }
  return encontrados;
}
