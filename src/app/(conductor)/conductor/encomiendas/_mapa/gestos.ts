// ¿El conductor tiene el mapa en la mano? (dueño, 2026-12-02: «si tienes centrar no puedes hacer
// zoom ni moverte»). Cada easeTo de MapLibre corta el gesto en curso (Camera._stop →
// _stopHandlers), y con «Centrar» la cámara se mueve con cada lectura del GPS (cada 1 s, o 250 ms
// con el GPS simulado rápido): mientras haya un dedo o el mouse apoyado, o recién se usó la rueda,
// la cámara espera. Antes solo se miraba el toque con el dedo: el mouse y la rueda se cortaban.
// Puro, con el reloj inyectable para probarlo (pruebas/gestos-mapa.test.mjs).

/** Cuánto se espera después del último giro de la rueda: entre dos giros no hay evento. */
export const MS_TRAS_RUEDA = 400;

/** Cuánto se espera después de levantar el último dedo: el doble toque (y tocar-mantener-arrastrar
 *  para acercar) tiene un hueco entre los dos toques, y un easeTo ahí borra la cuenta de toques
 *  de MapLibre (MAX_TAP_INTERVAL = 500 ms; revisión 2026-12-02). */
export const MS_TRAS_SOLTAR = 500;

type Reloj = {
  programar: (fn: () => void, ms: number) => unknown;
  cancelar: (id: unknown) => void;
};

const RELOJ: Reloj = {
  programar: (fn, ms) => setTimeout(fn, ms),
  cancelar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export function crearGestos(reloj: Reloj = RELOJ) {
  const apoyados = new Set<number>();
  let rueda: unknown = null;
  let soltado: unknown = null;
  const esperar = (actual: unknown, ms: number, fin: () => void) => {
    if (actual != null) reloj.cancelar(actual);
    return reloj.programar(fin, ms);
  };
  return {
    /** Un dedo o el botón del mouse sobre el mapa. El primero de un gesto nuevo borra lo que
     *  hubiera quedado de otro: un «levantar» perdido no deja la cámara quieta para siempre. */
    apoyar(id: number, primario: boolean) {
      if (primario) apoyados.clear();
      apoyados.add(id);
    },
    levantar(id: number) {
      if (!apoyados.delete(id) || apoyados.size > 0) return;
      soltado = esperar(soltado, MS_TRAS_SOLTAR, () => {
        soltado = null;
      });
    },
    rodar() {
      rueda = esperar(rueda, MS_TRAS_RUEDA, () => {
        rueda = null;
      });
    },
    /** La app dejó de verse (llamada, Google Maps): lo apoyado ya no sigue apoyado. */
    soltarTodo() {
      apoyados.clear();
      for (const t of [rueda, soltado]) if (t != null) reloj.cancelar(t);
      rueda = null;
      soltado = null;
    },
    enCurso: () => apoyados.size > 0 || rueda != null || soltado != null,
  };
}
