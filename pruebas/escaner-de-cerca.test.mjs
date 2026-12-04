// El escáner en vivo de cerca (terreno 2026-12-03: «cuando acerco más la cámara no pasa nada»; el
// dueño pidió todos los arreglos el 2026-12-04). Lo que se prueba:
//   · un cuadro sin código cuenta para la etiqueta abierta si su texto la ancla (su OF suelta o el
//     nombre ya leído con su código), y reabre la cerrada a medias; sin ancla, la regla de siempre;
//   · el teléfono que un cuadro vio en la zona del remitente no queda firme como el del destinatario;
//   · la OF impresa confirma solo el bulto impreso, si se lee;
//   · un número con una letra pegada no vota; un celular partido en dos renglones se junta.
// Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";

const { pasoDelCuadro, SALIDA_MS, VISTOS_INICIAL } = await import("@/lib/encomiendas/lectura/etiqueta/sesion-viva");
const { resultadoVotos } = await import("@/lib/encomiendas/lectura/etiqueta/votos");
const { anclaDeLaEtiqueta, telefonosDelRemitente, traeSuOf } = await import("@/lib/encomiendas/lectura/etiqueta/de-cerca");
const { leerEtiqueta } = await import("@/lib/encomiendas/lectura/etiqueta/index");
const { juntarNumerosPartidos, sinDigitosDudosos, textoDeLaEtiqueta } = await import("@/lib/encomiendas/lectura/etiqueta/posicion");

const codigo = (of, bulto = 1) => `92000022561467${of}${String(bulto).padStart(3, "0")}`;
const A = "200000301";
const B = "200000302";
const DE_LEJOS = `O.F. ${A}\nDESTINATARIO: ANA ROJAS\nTel. 9?????678\nCONTADO\nR15 ARICA DOMICILIO`;
const DE_CERCA = "DESTINATARIO: ANA ROJAS\nTEL: 56912345678";

/** Lo que hace el hook con cada paso (use-escaner-vivo.ts), sin pantalla. */
function sesion() {
  const s = { actual: null, cerradas: [] };
  s.cuadro = (codigos, texto, ahora) => {
    const { paso } = pasoDelCuadro(s.actual, { codigos, texto }, ahora, null, new Set());
    if (paso.tipo === "salio") {
      s.actual.aMedias = true;
      s.cerradas.push("a medias");
    } else if (paso.tipo === "nueva") {
      s.actual = { codigo: paso.codigo, votos: paso.votos, ultimoCodigo: ahora, leida: false };
    } else if (paso.tipo === "sumar" && s.actual) {
      s.actual.votos = paso.votos;
      if (paso.conCodigo || paso.ancla) {
        s.actual.ultimoCodigo = ahora;
        s.actual.aMedias = false;
      }
      if (paso.listo) {
        s.actual.leida = true;
        s.cerradas.push("completa");
      }
    }
    return paso;
  };
  s.telefono = () => resultadoVotos(s.actual.votos).lectura.telefono;
  return s;
}

test("de cerca, sin el código, el nombre ya leído ancla el cuadro: el teléfono queda firme y la etiqueta completa", () => {
  const s = sesion();
  for (let t = 0; t < 4; t++) s.cuadro([codigo(A)], DE_LEJOS, t * 160);
  assert.equal(s.telefono(), null, "de lejos la letra chica no se lee");
  // Se acerca: el código sale del cuadro. Pasan más de 1,5 s (antes la caja se cerraba a medias).
  let paso;
  for (let t = 4; t < 16; t++) paso = s.cuadro([], DE_CERCA, t * 160);
  assert.equal(s.telefono(), "+56912345678");
  assert.ok(s.cerradas.includes("completa"), `la etiqueta quedó ${s.cerradas.join(", ") || "abierta"}`);
  assert.ok(!s.cerradas.includes("a medias"));
  assert.equal(paso.tipo, "nada", "ya leída, no se sigue sumando");
});

test("la OF impresa suelta (sin «O.F.», como la imprime la WEB) también ancla, y reabre la cerrada a medias", () => {
  const s = sesion();
  // De lejos sin nombre legible: el nombre no puede anclar.
  for (let t = 0; t < 3; t++) s.cuadro([codigo(A)], `O.F. ${A}\nTel. 9?????678\nCONTADO`, t * 160);
  // Un rato sin nada a la vista: se cierra a medias.
  s.cuadro([], "", 3 * 160 + SALIDA_MS + 100);
  assert.deepEqual(s.cerradas, ["a medias"]);
  const cerca = `MINI TKT 1\n${A}\nDESTINATARIO: ANA ROJAS\nTEL: 56912345678\nCONTADO`;
  for (let t = 0; t < 4; t++) s.cuadro([], cerca, 4000 + t * 160);
  assert.equal(s.actual.aMedias, false, "volvió a leerse");
  assert.equal(s.telefono(), "+56912345678");
});

test("sin ancla, un cuadro sin código sigue la regla de siempre: otro nombre u otra OF no votan", () => {
  const s = sesion();
  for (let t = 0; t < 4; t++) s.cuadro([codigo(A)], DE_LEJOS, t * 160);
  const otraPersona = "DESTINATARIO: JUAN SOTO\nTEL: 56987654321";
  for (let t = 4; t < 8; t++) s.cuadro([], otraPersona, t * 160);
  assert.equal(s.telefono(), null);
  const otraOf = `O.F. ${B}\nDESTINATARIO: ANA ROJAS\nTEL: 56987654321`;
  for (let t = 8; t < 12; t++) s.cuadro([], otraOf, t * 160);
  assert.equal(s.telefono(), null, "con otra OF impresa es otra caja, aunque el nombre se parezca");
  assert.equal(anclaDeLaEtiqueta(leerEtiqueta(otraOf), otraOf, A, "ANA ROJAS"), false);
  assert.equal(traeSuOf(`MINI TKT 1\n200.000.301`, A), true);
  assert.equal(traeSuOf(`TEL: 56920000030112`, A), false, "dígitos pegados: no es la OF suelta");
});

test("el teléfono del remitente visto en un cuadro no queda firme cuando en otros se pierde la palabra REMITENTE", () => {
  const conRemitente = `O.F. ${A}\nREMITENTE: TIENDA SPA\nTELEFONO: 987654000\nDESTINATARIO: ANA ROJAS\nTELEFONO:\nCONTADO`;
  assert.deepEqual(telefonosDelRemitente(conRemitente), ["+56987654000"]);
  // Sin «REMITENTE:», el teléfono de la tienda cae en la zona general y es el único a la vista.
  const sinRemitente = `O.F. ${A}\nTIENDA SPA\nTELEFONO: 987654000\nDESTINATARIO: ANA ROJAS\nTELEFONO:\nCONTADO`;
  assert.equal(leerEtiqueta(sinRemitente).telefono, "+56987654000", "el lector solo no lo distingue");
  const s = sesion();
  s.cuadro([codigo(A)], conRemitente, 0);
  for (let t = 1; t < 6; t++) s.cuadro([codigo(A)], sinRemitente, t * 160);
  assert.equal(s.telefono(), null, "el de la tienda no queda como el de Ana");
  // Y el cuadro que ve los dos teléfonos sin «REMITENTE:» vota el de ella.
  const losDos = `O.F. ${A}\nTIENDA SPA\nTELEFONO: 987654000\nDESTINATARIO: ANA ROJAS\nTELEFONO: 912345678\nCONTADO`;
  for (let t = 6; t < 9; t++) s.cuadro([codigo(A)], losDos, t * 160);
  assert.equal(s.telefono(), "+56912345678");
});

test("la OF impresa confirma en un cuadro solo el bulto impreso: una mala lectura del bulto no abre un bulto fantasma", () => {
  const abre = (bulto, impreso) =>
    pasoDelCuadro(null, { codigos: [codigo(A, bulto)], texto: `O.F. ${A}\nDESTINATARIO: ANA ROJAS\n${impreso}` }, 0, null, new Set(), VISTOS_INICIAL).paso.tipo;
  assert.equal(abre(2, "Bulto N° 001/002"), "nada", "el código dice bulto 2 y la etiqueta, el 1");
  assert.equal(abre(1, "Bulto N° 002/002"), "nada");
  assert.equal(abre(2, "Bulto N° 002/002"), "nueva", "el bulto 2 de verdad se abre al tiro");
  assert.equal(abre(1, "CONTADO"), "nueva", "sin el renglón del bulto, el 1 se abre como antes");
});

test("un número con una letra pegada no vota, y el teléfono bien leído sí", () => {
  const r = (texto) => [{ texto, x: 0, y: 0, ancho: 300, alto: 30 }];
  assert.equal(sinDigitosDudosos(r("TEL: 56912345B78"))[0].texto, "TEL: ???????????");
  assert.equal(sinDigitosDudosos(r("Tel. 91234567B"))[0].texto, "Tel. ?????????");
  assert.equal(sinDigitosDudosos(r("TEL: 56912345678"))[0].texto, "TEL: 56912345678");
  assert.equal(sinDigitosDudosos(r("Tel. 9 1234 567O"))[0].texto, "Tel. 9 1234 567O", "la O la traduce el lector: no se tapa");
  assert.equal(sinDigitosDudosos(r("RUT: 12.345.678-K"))[0].texto, "RUT: 12.345.678-K");
  assert.equal(sinDigitosDudosos(r("Pasaje 5B 1234"))[0].texto, "Pasaje 5B 1234");
  assert.equal(leerEtiqueta(`DESTINATARIO: ANA ROJAS\n${sinDigitosDudosos(r("Tel. 91234567B"))[0].texto}`).telefono, null);
});

test("un celular partido en dos renglones lado a lado se junta; lo que no da un celular, no", () => {
  const partido = [
    { texto: "DESTINATARIO: ANA ROJAS", x: 0, y: 0, ancho: 300, alto: 30 },
    { texto: "TEL: 569", x: 0, y: 40, ancho: 120, alto: 30 },
    { texto: "1234 5678", x: 140, y: 42, ancho: 140, alto: 30 },
  ];
  const juntos = juntarNumerosPartidos(partido);
  assert.equal(juntos.length, 2);
  assert.equal(leerEtiqueta(textoDeLaEtiqueta(juntos)).telefono, "+56912345678");
  assert.equal(leerEtiqueta(textoDeLaEtiqueta(partido)).telefono, null, "sin juntar no se leía");
  // Uno debajo del otro, o con otro número al lado: como venían.
  const abajo = [{ ...partido[1] }, { ...partido[2], x: 0, y: 80 }];
  assert.equal(juntarNumerosPartidos(abajo).length, 2);
  const otro = [{ ...partido[1] }, { ...partido[2], texto: "200000301" }];
  assert.equal(juntarNumerosPartidos(otro).length, 2);
  // Sin cajas (texto pegado): como llegó.
  assert.deepEqual(juntarNumerosPartidos([{ texto: "TEL: 569", x: 0, y: 0, ancho: 0, alto: 0 }]).length, 1);
});
