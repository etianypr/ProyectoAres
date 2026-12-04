// El escáner en vivo de etiquetas cuadro a cuadro (spec 028; fotos del dueño 2026-11-25):
// «al volver a abrir lee al instante, pero al seguir con la siguiente no funciona». Se
// prueban secuencias de cuadros inventadas como las que manda la cámara al cargar el auto:
// una caja tras otra, el bulto 2 de la misma OF, dos cajas en el cuadro, la etiqueta que
// sale de la cámara, POR PAGAR sin monto impreso y la etiqueta al revés. Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";

const sesionViva = await import("@/lib/encomiendas/lectura/etiqueta/sesion-viva");
const votos = await import("@/lib/encomiendas/lectura/etiqueta/votos");
const { CONTINUIDAD_MS, CUADROS_PARA_GIRAR, GIRO_INICIAL, RELOJ_INICIAL, SALIDA_MS, TOPE_HUECO_MS, avanzarReloj, claveEtiqueta, mismaEtiqueta, ofEscritaVigente, pasoDelCuadro, siguienteGiro, textoParaGirar } = sesionViva;

const codigo = (of, bulto = 1) => `92000022561467${of}${String(bulto).padStart(3, "0")}`;
const A = "200000101";
const B = "200000102";
const C = "200000103";
const TEXTO_A = "DESTINATARIO: ANA ROJAS\nTel. 912345678\nCONTADO\nR15 ARICA DOMICILIO";
const TEXTO_B = "DESTINATARIO: JUAN SOTO\nTel. 987654321\nPOR PAGAR\nTotal Monto O.F. $ 9.260\nR15 ARICA DOMICILIO";

/** La OF impresa de la caja del cuadro (o de la que se lee, en un cuadro sin código), como en toda
 *  etiqueta real: sin la posición de cada renglón (APK anterior a la 1.17.0) el texto vota solo si la
 *  trae (2026-12-02). Las pruebas de esa regla van aparte, sin esto. */
function conSuOf(codigos, texto, actual) {
  // Ya trae su «O.F. …» (no cuenta «Total Monto O.F.»).
  if (!texto || /(^|\n)O\.F\.\s*\d/.test(texto)) return texto;
  const ofs = [...new Set(codigos.map((c) => String(Number(c.slice(14, 23)))))];
  const of = ofs.length === 1 ? ofs[0] : codigos.length === 0 ? actual?.codigo.of : null;
  return of ? `O.F. ${of}\n${texto}` : texto;
}

/** Lo que hace el hook con cada paso, sin pantalla: cuenta bultos y etiquetas leídas. Una
 *  completa no se vuelve a leer; una cerrada a medias, sí. `cuadro` recibe el reloj de la
 *  cámara; `real`, la hora de verdad (con las trabas). */
function sesion() {
  const s = { actual: null, bultos: [], leidas: [], aMedias: [], completas: new Set(), reloj: RELOJ_INICIAL };
  const clave = claveEtiqueta;
  s.cuadro = (codigos, texto, ahora) => {
    const { paso } = pasoDelCuadro(s.actual, { codigos, texto: conSuOf(codigos, texto, s.actual) }, ahora, null, s.completas);
    if (paso.tipo === "salio") {
      s.aMedias.push(s.actual.codigo.of);
      s.actual.aMedias = true;
    } else if (paso.tipo === "nueva") {
      if (s.actual && !s.actual.leida && !s.actual.aMedias) s.aMedias.push(s.actual.codigo.of);
      s.actual = { codigo: paso.codigo, votos: paso.votos, ultimoCodigo: ahora, leida: s.completas.has(clave(paso.codigo)) };
      // El mismo bulto no se cuenta dos veces (el código trae su número).
      if (!s.bultos.includes(clave(paso.codigo))) s.bultos.push(clave(paso.codigo));
    } else if (paso.tipo === "sumar") {
      s.actual.votos = paso.votos;
      if (paso.conCodigo) {
        s.actual.ultimoCodigo = ahora;
        s.actual.aMedias = false;
      }
      if (paso.listo) {
        s.actual.leida = true;
        s.completas.add(clave(s.actual.codigo));
        s.leidas.push(s.actual.codigo.of);
      }
    }
    return paso;
  };
  s.real = (codigos, texto, real) => {
    s.reloj = avanzarReloj(s.reloj, real);
    return s.cuadro(codigos, texto, s.reloj.camara);
  };
  return s;
}

test("una caja tras otra: cada una queda leída, sin cerrar el escáner", () => {
  const s = sesion();
  let t = 0;
  for (const [of, texto] of [[A, TEXTO_A], [B, TEXTO_B], [C, TEXTO_A.replace("ANA ROJAS", "PEDRO DIAZ")]]) {
    s.cuadro([codigo(of)], texto, (t += 200));
    s.cuadro([codigo(of)], texto, (t += 200));
    s.cuadro([], "", (t += 200)); // pasando a la siguiente, sin código
  }
  assert.deepEqual(s.leidas, [A, B, C]);
  assert.deepEqual(s.aMedias, []);
});

test("el bulto 2 de la misma OF es otra caja: se cuenta (antes nunca sumaba)", () => {
  const s = sesion();
  s.cuadro([codigo(A, 1)], TEXTO_A, 0);
  s.cuadro([codigo(A, 1)], TEXTO_A, 200);
  s.cuadro([codigo(A, 2)], TEXTO_A, 600);
  s.cuadro([codigo(A, 2)], TEXTO_A, 800);
  assert.deepEqual(s.bultos, [`${A}-1`, `${A}-2`]);
  assert.deepEqual(s.leidas, [A, A]);
});

test("la misma caja leída otra vez no se cuenta de nuevo", () => {
  const s = sesion();
  for (let t = 0; t < 2000; t += 200) s.cuadro([codigo(A, 1)], TEXTO_A, t);
  assert.deepEqual(s.bultos, [`${A}-1`]);
  assert.deepEqual(s.leidas, [A]);
});

test("dos cajas en el cuadro: se sigue con la que se estaba leyendo, sin mezclar su texto", () => {
  const s = sesion();
  s.cuadro([codigo(A)], TEXTO_A, 0);
  // ML Kit cambia el orden de los códigos de un cuadro a otro.
  const p1 = s.cuadro([codigo(B), codigo(A)], `${TEXTO_B}\n${TEXTO_A}`, 200);
  const p2 = s.cuadro([codigo(A), codigo(B)], `${TEXTO_A}\n${TEXTO_B}`, 400);
  assert.deepEqual([p1.tipo, p2.tipo], ["sumar", "sumar"]);
  assert.deepEqual(s.bultos, [`${A}-1`], "no salta a la otra caja ni vuelve");
  assert.equal(s.actual.votos.cuadros, 3);
  assert.deepEqual(s.leidas, [], "el texto con dos OF no cuenta: falta un cuadro solo");
  s.cuadro([codigo(A)], TEXTO_A, 600);
  assert.deepEqual(s.leidas, [A]);
});

test("la caja ya leída sigue a la vista y llega otra: se pasa a la nueva (dueño, 2026-12-01)", () => {
  // «No leía todas las etiquetas cuando aparecían nuevas»: la cámara ve el cuadro entero y la
  // caja recién leída sigue ahí; antes la nueva nunca se abría.
  const s = sesion();
  s.cuadro([codigo(A)], TEXTO_A, 0);
  s.cuadro([codigo(A)], TEXTO_A, 200);
  assert.deepEqual(s.leidas, [A]);
  const p = s.cuadro([codigo(A), codigo(B)], `${TEXTO_A}\n${TEXTO_B}`, 400);
  assert.equal(p.tipo, "nueva");
  assert.deepEqual(s.bultos, [`${A}-1`, `${B}-1`], "se cuenta el bulto de la nueva");
  // Ya en B, con A todavía a la vista, se sigue con B y no se vuelve a A.
  assert.equal(s.cuadro([codigo(A), codigo(B)], `${TEXTO_A}\n${TEXTO_B}`, 600).tipo, "sumar");
  s.cuadro([codigo(B)], TEXTO_B, 800);
  s.cuadro([codigo(B)], TEXTO_B, 1000);
  assert.deepEqual(s.leidas, [A, B]);
});

test("la caja a medio leer no pierde el turno si su código falla un cuadro con la ya leída a la vista", () => {
  // Antes el cuadro con solo A (ya leída) reabría A: B se cerraba a medias y empezaba de cero.
  const s = sesion();
  s.cuadro([codigo(A)], TEXTO_A, 0);
  s.cuadro([codigo(A)], TEXTO_A, 200);
  s.cuadro([codigo(A), codigo(B)], `${TEXTO_A}\n${TEXTO_B}`, 400);
  const p = s.cuadro([codigo(A)], TEXTO_A, 600);
  assert.equal(p.tipo, "nada", "el texto de A no vota por B ni A le quita el turno");
  assert.deepEqual(s.aMedias, []);
  s.cuadro([codigo(B)], TEXTO_B, 800);
  s.cuadro([codigo(B)], TEXTO_B, 1000);
  assert.deepEqual(s.leidas, [A, B]);
  // Sin el código de B un buen rato, B salió aunque A siga a la vista.
  const s2 = sesion();
  s2.cuadro([codigo(A)], TEXTO_A, 0);
  s2.cuadro([codigo(A)], TEXTO_A, 200);
  s2.cuadro([codigo(B)], "", 400);
  assert.equal(s2.cuadro([codigo(A)], TEXTO_A, 400 + SALIDA_MS + 100).tipo, "salio");
});

test("entre cajas ya leídas no salta de una a otra", () => {
  const s = sesion();
  for (const [of, texto, t] of [[A, TEXTO_A, 0], [C, TEXTO_A, 600]]) {
    s.cuadro([codigo(of)], texto, t);
    s.cuadro([codigo(of)], texto, t + 200);
  }
  assert.deepEqual(s.leidas, [A, C]);
  const p = s.cuadro([codigo(A), codigo(C)], "", 1000);
  assert.equal(p.tipo, "sumar", "sigue en la que estaba (C), ya completa");
  assert.deepEqual(s.bultos, [`${A}-1`, `${C}-1`]);
});

test("la OF escrita a mano vale solo mientras se lee esa caja", () => {
  const escrita = { codigo: { of: A, bulto: null }, escrita: true };
  assert.equal(ofEscritaVigente(escrita, A), A);
  assert.equal(ofEscritaVigente({ codigo: { of: B, bulto: 1 } }, A), null, "ya se lee otra: no la reabre");
  assert.equal(ofEscritaVigente(null, A), null);
  assert.equal(ofEscritaVigente(escrita, null), null);
});

test("dos cajas de la misma OF en el cuadro: sigue con la suya", () => {
  const s = sesion();
  s.cuadro([codigo(A, 1)], TEXTO_A, 0);
  s.cuadro([codigo(A, 2), codigo(A, 1)], TEXTO_A, 200);
  assert.deepEqual(s.bultos, [`${A}-1`]);
});

test("un cuadro sin código cuenta si el código se vio recién; sin verlo un rato, salió", () => {
  const s = sesion();
  s.cuadro([codigo(A)], "DESTINATARIO: ANA ROJAS", 0);
  const recien = s.cuadro([], TEXTO_A, CONTINUIDAD_MS - 100);
  assert.equal(recien.tipo, "sumar");
  assert.equal(s.actual.votos.cuadros, 2);
  assert.equal(s.cuadro([], "", CONTINUIDAD_MS + 100).tipo, "nada", "entre la continuidad y la salida, espera");
  assert.equal(s.cuadro([], "", SALIDA_MS + 100).tipo, "salio");
  assert.deepEqual(s.aMedias, [A]);
  assert.equal(s.cuadro([], "", SALIDA_MS + 300).tipo, "nada", "ya cerrada, no se cierra dos veces");
});

test("el reloj de la cámara no cuenta las trabas: un hueco entre cuadros vale a lo más TOPE_HUECO_MS", () => {
  let r = avanzarReloj(RELOJ_INICIAL, 10_000);
  assert.equal(r.camara, 0, "el primer cuadro no avanza");
  r = avanzarReloj(r, 10_200);
  assert.equal(r.camara, 200);
  r = avanzarReloj(r, 13_200); // la cámara trabada 3 s
  assert.equal(r.camara, 200 + TOPE_HUECO_MS);
  r = avanzarReloj({ ...r, real: 0 }, 60_000); // tras una pausa (un ⚠) o al volver a prender
  assert.equal(r.camara, 200 + TOPE_HUECO_MS);
});

test("una traba de la cámara no da por salida la etiqueta que sigue en la mano (antes quedaba en «Solo el código»)", () => {
  const s = sesion();
  s.real([codigo(A)], "", 1000);
  s.real([codigo(A)], "", 1200);
  // 2,5 s sin cuadros y el primero de vuelta sin código: con el reloj de verdad, «salió».
  assert.notEqual(s.real([], "", 3700).tipo, "salio");
  s.real([codigo(A)], TEXTO_A, 3900);
  s.real([codigo(A)], TEXTO_A, 4100);
  assert.deepEqual(s.aMedias, []);
  assert.deepEqual(s.leidas, [A]);
});

test("la etiqueta que sale de verdad (cuadros llegando, sin su código) se cierra igual", () => {
  const s = sesion();
  s.real([codigo(A)], "", 1000);
  let t = 1000;
  while (s.aMedias.length === 0 && t < 10_000) s.real([], "", (t += 200));
  assert.deepEqual(s.aMedias, [A]);
  assert.ok(t - 1000 <= SALIDA_MS + 200, `se cerró a los ${t - 1000} ms`);
});

test("la cerrada a medias se sigue leyendo si su código vuelve", () => {
  const s = sesion();
  s.cuadro([codigo(A)], "", 0);
  assert.equal(s.cuadro([], "", SALIDA_MS + 100).tipo, "salio");
  s.cuadro([codigo(A)], TEXTO_A, SALIDA_MS + 300);
  s.cuadro([codigo(A)], TEXTO_A, SALIDA_MS + 500);
  assert.deepEqual(s.leidas, [A]);
  assert.deepEqual(s.bultos, [`${A}-1`]);
});

test("otra caja en medio: la primera, a medias, se sigue leyendo al volver; una completa no", () => {
  const s = sesion();
  s.cuadro([codigo(A)], "", 0);
  s.cuadro([codigo(B)], TEXTO_B, 200);
  s.cuadro([codigo(B)], TEXTO_B, 400);
  s.cuadro([codigo(A)], TEXTO_A, 600);
  s.cuadro([codigo(A)], TEXTO_A, 800);
  assert.deepEqual(s.aMedias, [A]);
  assert.deepEqual(s.leidas, [B, A]);
  s.cuadro([codigo(B)], TEXTO_B, 1000);
  s.cuadro([codigo(B)], TEXTO_B, 1200);
  assert.deepEqual(s.leidas, [B, A], "B ya estaba completa: no se lee otra vez");
  assert.deepEqual(s.bultos, [`${A}-1`, `${B}-1`]);
});

test("otra caja antes de terminar la anterior: la anterior se cierra a medias y la nueva empieza de cero", () => {
  const s = sesion();
  s.cuadro([codigo(A)], TEXTO_A, 0);
  s.cuadro([codigo(B)], TEXTO_B, 200);
  assert.deepEqual(s.aMedias, [A]);
  assert.equal(s.actual.votos.cuadros, 1);
});

test("POR PAGAR sin monto impreso queda leída con el monto por revisar, sin esperar", () => {
  const texto = "DESTINATARIO: ANA SOTO\nRUT: 11111111-1 TELEFONO: 912345678\nPOR PAGAR\nTotal Monto O.F.\nFECHA NORMAL ENTREGA";
  const s = sesion();
  s.cuadro([codigo(A)], texto, 0);
  const p = s.cuadro([codigo(A)], texto, 200);
  assert.equal(p.listo, true);
  assert.deepEqual(s.leidas, [A]);
});

test("POR PAGAR con el monto leído en algún cuadro: espera que el monto quede firme", () => {
  const sinMonto = "DESTINATARIO: ANA SOTO\nTel. 912345678\nPOR PAGAR\nTotal Monto O.F.\nFECHA NORMAL ENTREGA";
  const s = sesion();
  s.cuadro([codigo(A)], sinMonto.replace("Total Monto O.F.", "Total Monto O.F. $9.260"), 0);
  s.cuadro([codigo(A)], sinMonto, 200);
  s.cuadro([codigo(A)], sinMonto, 400);
  assert.deepEqual(s.leidas, [], "un cuadro vio $9.260: no se da por «sin monto»");
});

test("la OF escrita a mano vale por cualquier bulto de esa OF", () => {
  assert.equal(mismaEtiqueta({ of: "101", bulto: null }, { of: "101", bulto: 2 }), true);
  assert.equal(mismaEtiqueta({ of: "101", bulto: 1 }, { of: "101", bulto: 2 }), false);
  assert.equal(mismaEtiqueta({ of: "101", bulto: 1 }, { of: "102", bulto: 1 }), false);
});

test("el texto de una etiqueta con la OF escrita cuenta aunque el código no se lea", () => {
  const { paso } = pasoDelCuadro(null, { codigos: [], texto: `O.F. ${A}\n${TEXTO_A}` }, 0, A);
  assert.equal(paso.tipo, "nueva");
  assert.deepEqual(paso.codigo, { of: A, bulto: null });
});

test("la foto se guarda solo si es de esta etiqueta (antes, la de la caja siguiente quedaba en el pedido)", () => {
  const { fotoEsDe } = sesionViva;
  assert.equal(fotoEsDe({ codigos: [codigo(A)], texto: "" }, A), true);
  assert.equal(fotoEsDe({ codigos: [codigo(B)], texto: TEXTO_B }, A), false, "el conductor ya pasó a otra caja");
  assert.equal(fotoEsDe({ codigos: [codigo(A), codigo(B)], texto: "" }, A), false, "dos etiquetas en la foto");
  assert.equal(fotoEsDe({ codigos: [], texto: `O.F. ${A}\n${TEXTO_A}` }, A), true, "sin código, por su OF impresa");
  assert.equal(fotoEsDe({ codigos: [], texto: TEXTO_A }, A), false, "sin código ni OF: no se sabe de quién es");
});

test("OF fuera del día: al pedido nuevo va solo lo firme, y la foto solo si es de esa etiqueta (dueño, 2026-11-25)", async () => {
  const { etiquetaParaPedido, soloLaOf } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/guardar-etiqueta-viva");
  const foto = (codigos) => ({ imagen: new Blob(["x"]), codigos, texto: "" });
  const s = sesion();
  s.cuadro([codigo(B)], TEXTO_B, 0);
  const uno = etiquetaParaPedido(s.actual.codigo, s.actual.votos, null);
  assert.deepEqual([uno.of, uno.nombre, uno.telefono, uno.porPagar, uno.montoPorPagar], [B, null, null, null, null], "visto en un cuadro: nada");
  s.cuadro([codigo(B)], TEXTO_B, 200);
  const dos = etiquetaParaPedido(s.actual.codigo, s.actual.votos, foto([codigo(B)]));
  assert.deepEqual([dos.bulto, dos.nombre, dos.telefono, dos.porPagar, dos.montoPorPagar], [1, "JUAN SOTO", "+56987654321", true, 9260]);
  assert.ok(dos.foto, "la foto de su etiqueta va");
  assert.equal(etiquetaParaPedido(s.actual.codigo, s.actual.votos, foto([codigo(A)])).foto, null, "la de otra caja, no");
  assert.deepEqual(soloLaOf(A), { of: A, bulto: null, nombre: null, telefono: null, direccion: null, porPagar: null, montoPorPagar: null, bultos: null, foto: null });
});

// ------------------------------------------------------------------ etiqueta girada

const AL_REVES = "VDIqqI ∀Ɔ∩ꓤ OIƆI∩ꓤ qo ɐuɐ sɐɟoɹ ɹǝʇ ʇǝl ɯnpʇo ɐɹɯɐ ɐɯʇpu ɐɹǝ ɔɐɹ";

test("la etiqueta al revés: tras unos cuadros con código y texto ilegible se prueba girada", () => {
  let e = GIRO_INICIAL;
  for (let i = 0; i < CUADROS_PARA_GIRAR - 1; i++) e = siguienteGiro(e, true, AL_REVES);
  assert.equal(e.giro, 0, "todavía no");
  e = siguienteGiro(e, true, AL_REVES);
  assert.equal(e.giro, 180, "primero al revés: lo más común en el auto");
  // Entre cada torcido se vuelve a probar derecho (la caja siguiente suele venir derecha).
  const orden = [];
  for (let k = 0; k < 5; k++) {
    for (let i = 0; i < CUADROS_PARA_GIRAR; i++) e = siguienteGiro(e, true, AL_REVES);
    orden.push(e.giro);
  }
  assert.deepEqual(orden, [0, 90, 0, 270, 0]);
});

test("tras una caja al revés, la siguiente derecha se lee a los CUADROS_PARA_GIRAR cuadros", () => {
  // Antes probaba 90 y 270 antes de volver a 0: tres veces más cuadros leídos revueltos.
  let e = { giro: 180, sinAncla: 0 };
  for (let i = 0; i < CUADROS_PARA_GIRAR; i++) e = siguienteGiro(e, true, AL_REVES);
  assert.equal(e.giro, 0);
  // Leída derecha, la caja al revés que sigue se prueba primero a 180 (no sigue con 90).
  e = siguienteGiro(e, true, TEXTO_A);
  for (let i = 0; i < CUADROS_PARA_GIRAR; i++) e = siguienteGiro(e, true, AL_REVES);
  assert.equal(e.giro, 180);
});

test("el giro que sirvió se queda para la siguiente caja", () => {
  let e = { giro: 180, sinAncla: 2 };
  e = siguienteGiro(e, true, TEXTO_A);
  assert.deepEqual(e, { giro: 180, sinAncla: 0 });
});

test("sin código, o con poco texto (lejos o movida), no se gira", () => {
  let e = GIRO_INICIAL;
  for (let i = 0; i < 10; i++) e = siguienteGiro(e, false, AL_REVES);
  for (let i = 0; i < 10; i++) e = siguienteGiro(e, true, "xq wz");
  assert.deepEqual(e, GIRO_INICIAL);
});

test("al pedido va solo lo firme: lo visto en un cuadro queda sin leer", () => {
  const { soloLoFirme } = sesionViva;
  const s = sesion();
  s.cuadro([codigo(B)], TEXTO_B, 0);
  const { resultadoVotos } = votos;
  const firme = soloLoFirme(resultadoVotos(s.actual.votos));
  assert.deepEqual([firme.destinatario, firme.telefono, firme.porPagar, firme.montoPorPagar, firme.bultosTotal], [null, null, null, null, null]);
  s.cuadro([codigo(B)], TEXTO_B, 200);
  const dos = soloLoFirme(resultadoVotos(s.actual.votos));
  assert.deepEqual([dos.destinatario, dos.telefono, dos.porPagar, dos.montoPorPagar], ["JUAN SOTO", "+56987654321", true, 9260]);
});

test("OF escrita a mano y el código de otra caja de esa OF con su bulto: se cuenta (dueño, 2026-12-01)", () => {
  // «Debería contarse si es que se lee esa OF en un bulto»: antes la caja hermana se tomaba por la
  // escrita (la escrita vale por cualquier bulto) y nunca sumaba.
  const s = sesion();
  s.actual = { codigo: { of: A, bulto: null }, votos: null, ultimoCodigo: 0, leida: false, escrita: true };
  const p = s.cuadro([codigo(A, 2)], TEXTO_A, 200);
  assert.equal(p.tipo, "nueva");
  assert.deepEqual(s.bultos, [`${A}-2`]);
  // Su texto impreso, sin código, sigue siendo de la escrita mientras es la en curso.
  const escrita = { codigo: { of: A, bulto: null }, votos: null, ultimoCodigo: 0, leida: false };
  assert.equal(pasoDelCuadro(escrita, { codigos: [], texto: `O.F. ${A}
${TEXTO_A}` }, 100, A).paso.tipo, "sumar");
});

test("el texto de la caja vecina (otra OF impresa) no vota por la del código (dueño, 2026-12-01)", () => {
  const s = sesion();
  // El código es de A; la letra que se lee, de la etiqueta de B que está al lado.
  const deB = `O.F. ${B.replace(/0102$/, "9999")}
${TEXTO_B}`;
  s.cuadro([codigo(A)], deB, 0);
  s.cuadro([codigo(A)], deB, 200);
  const { resultadoVotos } = votos;
  const r = resultadoVotos(s.actual.votos);
  assert.equal(r.lectura.destinatario, null, "el nombre de la otra caja no queda en este pedido");
  assert.equal(r.lectura.telefono, null);
  // Con el texto recortado por posición (APK 1.17.0), uno o dos dígitos mal leídos en la OF impresa
  // siguen contando (0 por 8).
  const malLeida = `O.F. ${A.replace(/1$/, "7")}
${TEXTO_A}`;
  let actual = null;
  for (const t of [0, 200]) {
    const { paso } = pasoDelCuadro(actual, { codigos: [codigo(A)], texto: malLeida, textoDe: () => malLeida }, t);
    actual = { codigo: { of: A, bulto: 1 }, votos: paso.votos, ultimoCodigo: t, leida: false };
  }
  assert.equal(resultadoVotos(actual.votos).lectura.destinatario, "ANA ROJAS");
});

test("sin la posición de cada renglón, o sin código en el cuadro, el texto vota solo con la OF exacta (dueño, 2026-12-02)", () => {
  // Las cajas vecinas de una misma guía tienen OF que difieren en uno o dos dígitos: sin recorte,
  // el texto de la de al lado pasaba por mala lectura y su nombre quedaba en este pedido.
  const { resultadoVotos } = votos;
  const vecina = `O.F. ${A.replace(/1$/, "4")}\nDESTINATARIO: PEDRO DIAZ\nTel. 911112222\nCONTADO`;
  let actual = null;
  for (const t of [0, 200, 400]) {
    const { paso } = pasoDelCuadro(actual, { codigos: [codigo(A)], texto: vecina }, t);
    actual = { codigo: { of: A, bulto: 1 }, votos: paso.votos, ultimoCodigo: t, leida: false };
  }
  assert.equal(resultadoVotos(actual.votos).lectura.destinatario, null, "sin posición, una OF a un dígito no vota");
  // Con la OF exacta, sí.
  const propia = `O.F. ${A}\n${TEXTO_A}`;
  const { paso } = pasoDelCuadro(actual, { codigos: [codigo(A)], texto: propia }, 600);
  assert.equal(paso.votos.conteo.destinatario[JSON.stringify("ANA ROJAS")], 1);
  // Un cuadro sin código (la caja siguiente ya entró) vota solo con la OF exacta.
  const enCurso = { codigo: { of: A, bulto: 1 }, votos: paso.votos, ultimoCodigo: 600, leida: false };
  const sinCodigo = pasoDelCuadro(enCurso, { codigos: [], texto: vecina }, 700);
  assert.equal(sinCodigo.paso.votos.conteo.destinatario[JSON.stringify("PEDRO DIAZ")], undefined);
});

test("el giro se decide con el texto de la caja que se lee, no con el de la vecina a la vista (2026-12-02)", () => {
  // La caja en curso está al revés (texto revuelto) y la de al lado, derecha y legible: con el texto del
  // cuadro entero parecía que el giro servía y la caja al revés no se leía nunca.
  const actual = { codigo: { of: A, bulto: 1 }, votos: null, ultimoCodigo: 0, leida: false };
  const todo = `${AL_REVES}\n${TEXTO_B}`;
  const textoDe = (c) => (c.of === A ? AL_REVES : TEXTO_B);
  assert.equal(textoParaGirar({ tipo: "sumar" }, actual, todo, textoDe), AL_REVES);
  let e = GIRO_INICIAL;
  for (let i = 0; i < CUADROS_PARA_GIRAR; i++) e = siguienteGiro(e, true, textoParaGirar({ tipo: "sumar" }, actual, todo, textoDe));
  assert.equal(e.giro, 180);
  // Sin posiciones (APK anterior), el del cuadro entero.
  assert.equal(textoParaGirar({ tipo: "sumar" }, actual, todo), todo);
});

// ------------------------------------------------- el código mal leído (dueño, 2026-12-03)
// «Se encontró la OF pero luego de haber cargado todos los datos me decía que no existía una OF
// inventada, con ciertos parecidos a la que se leyó»: un cuadro con el código mal leído abría otra
// caja. Ahora un código nuevo abre su caja visto igual en VISTAS_CODIGO_NUEVO cuadros, y el que se
// parece a otro visto hace poco, en VISTAS_PARECIDO.

/** Como el hook: lleva la caja en curso, las leídas y la cuenta de los códigos (`vistos`). La
 *  etiqueta imprime la OF buena: la de una mala lectura es la de su caja (`MAL_A` → A). Con
 *  `sinImpresa`, la OF impresa no se lee (lejos, o la letra chica borrosa). */
function sesionConfirmada({ sinImpresa = false } = {}) {
  const s = { actual: null, completas: new Set(), vistos: sesionViva.VISTOS_INICIAL, abiertas: [] };
  const impresos = (codigos) => codigos.map((c) => (c === MAL_A ? codigo(A) : c));
  s.cuadro = (codigos, texto, ahora, textoDe) => {
    const conOf = sinImpresa ? texto : conSuOf(impresos(codigos), texto, s.actual);
    const r = pasoDelCuadro(s.actual, { codigos, texto: conOf, textoDe }, ahora, null, s.completas, s.vistos);
    s.vistos = r.vistos;
    const paso = r.paso;
    if (paso.tipo === "nueva") {
      s.abiertas.push(claveEtiqueta(paso.codigo));
      s.actual = { codigo: paso.codigo, votos: paso.votos, ultimoCodigo: ahora, leida: s.completas.has(claveEtiqueta(paso.codigo)) };
    } else if (paso.tipo === "sumar") {
      s.actual.votos = paso.votos;
      if (paso.conCodigo) s.actual.ultimoCodigo = ahora;
      if (paso.listo) {
        s.actual.leida = true;
        s.completas.add(claveEtiqueta(s.actual.codigo));
      }
    }
    return paso;
  };
  return s;
}

/** El código de A con un dígito de la OF cambiado: la mala lectura. */
const MAL_A = codigo(A).replace(/101(\d{3})$/, "191$1");

test("con la caja leída, un cuadro con su código mal leído no abre una OF inventada (dueño, 2026-12-03)", () => {
  const { VISTAS_PARECIDO } = sesionViva;
  const s = sesionConfirmada();
  let t = 0;
  for (let i = 0; i < 4; i++) s.cuadro([codigo(A)], TEXTO_A, (t += 160));
  assert.equal(s.actual.leida, true);
  assert.deepEqual(s.abiertas, [claveEtiqueta({ of: A, bulto: 1 })]);
  // La mala lectura sola, junto a la buena, y otra vez sola: menos de VISTAS_PARECIDO veces.
  for (const codigos of [[MAL_A], [codigo(A), MAL_A], [codigo(A)]].slice(0, VISTAS_PARECIDO)) {
    assert.notEqual(s.cuadro(codigos, TEXTO_A, (t += 160)).tipo, "nueva");
  }
  assert.equal(s.abiertas.length, 1, "no se abrió la OF inventada");
  assert.equal(s.actual.codigo.of, A);
});

test("la caja vecina de verdad (OF a un dígito) se abre: se lee igual cuadro tras cuadro", () => {
  const { VISTAS_PARECIDO } = sesionViva;
  const s = sesionConfirmada({ sinImpresa: true });
  let t = 0;
  for (let i = 0; i < 4; i++) s.cuadro([codigo(A)], `O.F. ${A}\n${TEXTO_A}`, (t += 160));
  const pasos = [];
  // Con la posición de cada renglón (APK 1.17.0) su texto vota aunque la OF impresa no se lea.
  for (let i = 0; i < VISTAS_PARECIDO; i++) pasos.push(s.cuadro([codigo(B)], TEXTO_B, (t += 160), () => TEXTO_B).tipo);
  assert.deepEqual(pasos.slice(0, -1).filter((p) => p === "nueva"), [], "espera a confirmarse");
  assert.equal(pasos.at(-1), "nueva");
  assert.equal(s.actual.codigo.of, B);
  // Lo que su texto votó mientras se confirmaba no se pierde.
  assert.equal(votos.resultadoVotos(s.actual.votos).lectura.destinatario, "JUAN SOTO");
});

test("con su OF impresa al lado, el código se confirma en un cuadro: el que sale de a ratos se abre (terreno 2026-12-03)", () => {
  const s = sesionConfirmada();
  let t = 0;
  for (let i = 0; i < 4; i++) s.cuadro([codigo(A)], TEXTO_A, (t += 160));
  assert.equal(s.actual.leida, true);
  // Con cinta encima, el código de la caja siguiente sale en un cuadro de cada tantos.
  assert.equal(s.cuadro([codigo(C)], "DESTINATARIO: JUAN SOTO\nCONTADO", (t += 160)).tipo, "nueva");
  assert.equal(s.actual.codigo.of, C);
  // La vecina a un dígito, con su OF impresa, también: es la de verdad (la mala lectura no la trae).
  for (let i = 0; i < 4; i++) s.cuadro([codigo(C)], "DESTINATARIO: JUAN SOTO\nTel. 987654321\nCONTADO", (t += 160));
  assert.equal(s.cuadro([codigo(B)], "DESTINATARIO: ANA ROJAS\nCONTADO", (t += 160)).tipo, "nueva");
  // Sin la OF impresa (lejos), un cuadro solo no abre.
  const lejos = sesionConfirmada({ sinImpresa: true });
  assert.notEqual(lejos.cuadro([codigo(C)], "DESTINATARIO: JUAN SOTO", 160).tipo, "nueva");
  // La OF impresa a un dígito de la del código (la de la caja de al lado) no confirma.
  const vecina = sesionConfirmada({ sinImpresa: true });
  assert.notEqual(vecina.cuadro([codigo(C)], `O.F. ${B}\nDESTINATARIO: JUAN SOTO`, 160).tipo, "nueva");
});

test("un código nuevo abre su caja visto en dos cuadros; la mala lectura que llega antes que el bueno, no", () => {
  // Sin leer la OF impresa (lejos): solo cuentan las vistas.
  const s = sesionConfirmada({ sinImpresa: true });
  assert.equal(s.cuadro([MAL_A], TEXTO_A, 160).tipo, "nada", "un cuadro solo no abre");
  assert.equal(s.cuadro([codigo(A)], TEXTO_A, 320).tipo, "nada", "el bueno se parece a la mala lectura: espera");
  s.cuadro([codigo(A)], TEXTO_A, 480);
  assert.equal(s.cuadro([codigo(A)], TEXTO_A, 640).tipo, "nueva");
  assert.deepEqual(s.abiertas, [claveEtiqueta({ of: A, bulto: 1 })]);
  // Un código bien distinto, con dos cuadros.
  const otro = codigo("200555999");
  assert.equal(s.cuadro([otro], "", 800).tipo !== "nueva", true);
  assert.equal(s.cuadro([otro], "", 960).tipo, "nueva");
  // Con la OF impresa a la vista: la mala lectura no la trae y espera; el bueno la trae y abre al tiro.
  const cerca = sesionConfirmada();
  assert.equal(cerca.cuadro([MAL_A], TEXTO_A, 160).tipo, "nada", "la etiqueta imprime la OF buena, no la mal leída");
  assert.equal(cerca.cuadro([codigo(A)], TEXTO_A, 320).tipo, "nueva");
  assert.deepEqual(cerca.abiertas, [claveEtiqueta({ of: A, bulto: 1 })]);
});

test("la cuenta de un código se olvida si no se ve en SALIDA_MS", () => {
  const s = sesionConfirmada();
  let t = 0;
  for (let i = 0; i < 4; i++) s.cuadro([codigo(A)], TEXTO_A, (t += 160));
  s.cuadro([codigo(A), MAL_A], TEXTO_A, (t += 160));
  s.cuadro([codigo(A), MAL_A], TEXTO_A, (t += 160));
  t += SALIDA_MS + 100;
  s.cuadro([codigo(A), MAL_A], TEXTO_A, t);
  assert.equal(s.abiertas.length, 1, "dos vistas, un rato sin verla y otra: no suman tres");
});

test("una mala lectura repetida con la OF de otra caja del día no se lleva el nombre de la caja de debajo (revisión 2026-12-03)", () => {
  const s = sesionConfirmada();
  const deA = `O.F. ${A}\n${TEXTO_A}`;
  let t = 0;
  s.cuadro([codigo(A)], "O.F. " + A + "\nCONTADO", (t += 160));
  s.cuadro([codigo(A)], "O.F. " + A + "\nCONTADO", (t += 160));
  // La cámara lee el código de A como el de C (otra caja del día), siempre igual, alternando con A.
  // Con la caja de cada código (APK 1.17.0) el texto es el de debajo del código: el de A.
  for (const codigos of [[codigo(C)], [codigo(A)], [codigo(C)], [codigo(A)], [codigo(C)]]) s.cuadro(codigos, deA, (t += 160), () => deA);
  // Confirmada (tres vistas, se vio sin A), C se abre, pero sin nada del texto de A.
  assert.ok(s.abiertas.includes(claveEtiqueta({ of: C, bulto: 1 })));
  assert.equal(s.actual.codigo.of, C);
  assert.equal(votos.resultadoVotos(s.actual.votos)?.lectura.destinatario ?? null, null, "el texto de A no vota por C");
});

test("la caja que entra sin confirmar no vota por la que sale con su OF todavía a la vista (revisión 2026-12-03)", () => {
  const s = sesionConfirmada();
  let t = 0;
  s.cuadro([codigo(A)], `O.F. ${A}\nCONTADO`, (t += 160));
  s.cuadro([codigo(A)], `O.F. ${A}\nCONTADO`, (t += 160));
  assert.equal(s.actual.codigo.of, A);
  // A sale por arriba con su «O.F.» a la vista; B (a un dígito) entra con su nombre y su teléfono.
  const mezcla = `O.F. ${A}\nDESTINATARIO: JUAN SOTO\nTel. 987654321`;
  s.cuadro([codigo(B)], mezcla, (t += 160));
  s.cuadro([codigo(B)], mezcla, (t += 160));
  const enA = s.actual.codigo.of === A ? votos.resultadoVotos(s.actual.votos).lectura : null;
  assert.notEqual(enA?.destinatario, "JUAN SOTO");
});

test("la OF escrita a mano: una mala lectura a dos dígitos de su OF se parece (solo la OF, sin el bulto)", () => {
  const { codigoParecido } = sesionViva;
  assert.equal(codigoParecido({ of: "200000199", bulto: 1 }, { of: "200000101", bulto: null }), true);
  assert.equal(codigoParecido({ of: "200000101", bulto: 2 }, { of: "200000101", bulto: 1 }), true);
  assert.equal(codigoParecido({ of: "200555999", bulto: 1 }, { of: "200000101", bulto: 1 }), false);
});
