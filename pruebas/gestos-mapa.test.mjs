// «Centrar» no puede impedir mover ni acercar el mapa (dueño, 2026-12-02): mientras el conductor
// tiene el mapa en la mano —dedo, mouse o la rueda— la cámara espera, porque cada easeTo de MapLibre
// corta el gesto en curso. Y un «levantar» que se pierde no deja la cámara quieta para siempre.
import test from "node:test";
import assert from "node:assert/strict";

const { crearGestos, MS_TRAS_RUEDA, MS_TRAS_SOLTAR } = await import("@/app/(conductor)/conductor/encomiendas/_mapa/gestos");

/** Un reloj a mano: los temporizadores corren solo cuando se avanza. */
function relojFalso() {
  let ahora = 0;
  const pendientes = new Map();
  let id = 0;
  return {
    programar: (fn, ms) => (pendientes.set(++id, { fn, en: ahora + ms }), id),
    cancelar: (i) => pendientes.delete(i),
    avanzar(ms) {
      ahora += ms;
      for (const [i, t] of [...pendientes]) {
        if (t.en > ahora) continue;
        pendientes.delete(i);
        t.fn();
      }
    },
  };
}

test("un dedo o el mouse apoyado: la cámara espera hasta un rato después de levantarlo", () => {
  const reloj = relojFalso();
  const g = crearGestos(reloj);
  assert.equal(g.enCurso(), false);
  g.apoyar(1, true);
  assert.equal(g.enCurso(), true);
  g.levantar(1);
  assert.equal(g.enCurso(), true, "el hueco de un doble toque: un easeTo ahí borra la cuenta de toques");
  reloj.avanzar(MS_TRAS_SOLTAR);
  assert.equal(g.enCurso(), false);
});

test("doble toque: el segundo toque alarga la espera", () => {
  const reloj = relojFalso();
  const g = crearGestos(reloj);
  g.apoyar(1, true);
  g.levantar(1);
  reloj.avanzar(MS_TRAS_SOLTAR - 100);
  g.apoyar(2, true);
  g.levantar(2);
  reloj.avanzar(MS_TRAS_SOLTAR - 100);
  assert.equal(g.enCurso(), true);
  reloj.avanzar(100);
  assert.equal(g.enCurso(), false);
});

test("pellizco: con dos dedos sigue en curso hasta que se levanta el último", () => {
  const reloj = relojFalso();
  const g = crearGestos(reloj);
  g.apoyar(1, true);
  g.apoyar(2, false);
  g.levantar(1);
  assert.equal(g.enCurso(), true, "queda un dedo");
  g.levantar(2);
  reloj.avanzar(MS_TRAS_SOLTAR);
  assert.equal(g.enCurso(), false);
});

test("la rueda: espera un rato después del último giro (entre giros no hay evento)", () => {
  const reloj = relojFalso();
  const g = crearGestos(reloj);
  g.rodar();
  assert.equal(g.enCurso(), true);
  reloj.avanzar(MS_TRAS_RUEDA - 100);
  g.rodar();
  reloj.avanzar(MS_TRAS_RUEDA - 100);
  assert.equal(g.enCurso(), true, "el segundo giro alarga la espera");
  reloj.avanzar(200);
  assert.equal(g.enCurso(), false);
});

test("un «levantar» perdido no deja la cámara quieta para siempre", () => {
  const reloj = relojFalso();
  const g = crearGestos(reloj);
  g.apoyar(7, true); // la WebView nunca avisó que se levantó
  g.apoyar(8, true); // el primer dedo de un gesto nuevo
  g.levantar(8);
  reloj.avanzar(MS_TRAS_SOLTAR);
  assert.equal(g.enCurso(), false, "el primero de un gesto nuevo borra lo que quedó");
  g.apoyar(9, true);
  g.levantar(9);
  g.apoyar(10, true);
  g.rodar();
  g.soltarTodo(); // la app dejó de verse, o se tocó «Centrar»
  assert.equal(g.enCurso(), false);
  reloj.avanzar(MS_TRAS_RUEDA);
  assert.equal(g.enCurso(), false);
});
