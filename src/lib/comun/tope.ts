// Tope de tiempo para una consulta (spec 017, E9). Con señal mala —conectado
// pero sin que nada llegue— un fetch sin tope puede quedar colgado minutos:
// spinners que no terminan, una X deshabilitada y reintentos bloqueados.

/** Señal que corta la consulta a los `ms`, o antes si `senal` se aborta. */
export function tope(ms: number, senal?: AbortSignal | null): AbortSignal {
  const reloj = AbortSignal.timeout(ms);
  if (!senal) return reloj;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([senal, reloj]);
  // WebView sin AbortSignal.any: se juntan a mano. Antes quedaba solo `senal` y se perdía el tope
  // (la lectura de las fotos podía esperar para siempre; revisión 2026-12-01).
  const junta = new AbortController();
  const cortar = (s: AbortSignal) => () => junta.abort(s.reason);
  if (senal.aborted) junta.abort(senal.reason);
  else {
    senal.addEventListener("abort", cortar(senal), { once: true });
    reloj.addEventListener("abort", cortar(reloj), { once: true });
  }
  return junta.signal;
}
