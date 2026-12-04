// El escáner de etiquetas según dónde está cada renglón (dueño, 2026-12-01: «el mejor escáner de
// etiquetas», sin tocar los formatos). Lo de posicion.ts va por delante de `leerEtiqueta`: ordena
// las dos columnas y, con la caja del código, deja solo el texto de su etiqueta. Más las letras
// leídas dentro del teléfono y la duda de cada cuadro en los votos. Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";

const { leerEtiqueta } = await import("@/lib/encomiendas/lectura/etiqueta");
const { textoDeLaEtiqueta, codigosConCaja, sinDigitosDudosos, cajasEnElTexto } = await import("@/lib/encomiendas/lectura/etiqueta/posicion");
const { pasoDelCuadro } = await import("@/lib/encomiendas/lectura/etiqueta/sesion-viva");
const { resultadoVotos, sumarCuadro } = await import("@/lib/encomiendas/lectura/etiqueta/votos");

const r = (texto, x, y, ancho = 300, alto = 30) => ({ texto, x, y, ancho, alto });
const unido = (renglones) => renglones.map((x) => x.texto).join("\n");
const codigoDe = (of, bulto = 1) => `92000022561467${of}${String(bulto).padStart(3, "0")}`;

// REMITENTE y DESTINATARIO lado a lado, en el orden cruzado en que los da ML Kit.
const DOS_COLUMNAS = [
  r("REMITENTE:", 0, 0),
  r("DESTINATARIO:", 400, 0),
  r("TIENDA SPA", 0, 40),
  r("ANA ROJAS", 400, 40),
  r("Tel 988887777", 0, 80),
  r("Tel 912345678", 400, 80),
  r("CONTADO", 400, 120),
  r("R15 ARICA DOMICILIO", 0, 200, 700),
];

test("dos columnas: se lee una columna y después la otra (antes, el nombre y el teléfono de la tienda)", () => {
  const antes = leerEtiqueta(unido(DOS_COLUMNAS));
  assert.notEqual(antes.destinatario, "ANA ROJAS", "el orden de ML Kit daba otro nombre");
  const l = leerEtiqueta(textoDeLaEtiqueta(DOS_COLUMNAS));
  assert.equal(l.destinatario, "ANA ROJAS");
  assert.equal(l.telefono, "+56912345678");
  assert.equal(l.porPagar, false);
});

test("sin las dos cabeceras lado a lado, el texto va como llegó (las etiquetas de hoy no cambian)", () => {
  const una = [r("DESTINATARIO: ANA ROJAS", 0, 0), r("Tel 912345678", 0, 40), r("REMITENTE: TIENDA SPA", 0, 80), r("CONTADO", 0, 120)];
  assert.equal(textoDeLaEtiqueta(una), unido(una));
  const sinCajas = una.map((x) => ({ ...x, ancho: 0, alto: 0 }));
  assert.equal(textoDeLaEtiqueta(sinCajas), unido(una));
});

// Dos etiquetas lado a lado en el cuadro: la de A (código en 0..400) y la de B (código en 900..1300).
const DOS_ETIQUETAS = [
  r("DESTINATARIO: ANA ROJAS", 0, 60, 380),
  r("DESTINATARIO: JUAN SOTO", 900, 60, 380),
  r("Tel 912345678", 0, 110, 380),
  r("Tel 987654321", 900, 110, 380),
  r("CONTADO", 0, 160, 200),
  r("POR PAGAR", 900, 160, 200),
];
const CAJA_A = { x: 0, y: 300, ancho: 400, alto: 80 };
const CAJA_B = { x: 900, y: 300, ancho: 400, alto: 80 };

test("con la caja del código: solo el texto de su etiqueta (la caja vecina queda fuera)", () => {
  const a = leerEtiqueta(textoDeLaEtiqueta(DOS_ETIQUETAS, { codigo: CAJA_A }));
  assert.deepEqual([a.destinatario, a.telefono, a.porPagar], ["ANA ROJAS", "+56912345678", false]);
  const b = leerEtiqueta(textoDeLaEtiqueta(DOS_ETIQUETAS, { codigo: CAJA_B, otros: [CAJA_A] }));
  assert.deepEqual([b.destinatario, b.telefono, b.porPagar], ["JUAN SOTO", "+56987654321", true]);
});

test("el recorte sin ninguna palabra de etiqueta no se usa: mejor todo lo suyo que nada", () => {
  const lejos = { x: 5000, y: 5000, ancho: 400, alto: 80 };
  assert.equal(textoDeLaEtiqueta(DOS_ETIQUETAS, { codigo: lejos }), unido(DOS_ETIQUETAS));
});

test("dos códigos en el cuadro: con sus cajas, cada etiqueta vota su propio texto (antes el cuadro se botaba)", () => {
  const A = "200000101";
  const B = "200000102";
  const cajas = codigosConCaja([
    { valor: codigoDe(A), ...CAJA_A },
    { valor: codigoDe(B), ...CAJA_B },
    { valor: "https://otra.cosa/qr", x: 10, y: 10, ancho: 50, alto: 50 },
  ]);
  assert.deepEqual(cajas.map((c) => c.codigo.of), [A, B], "solo los de Starken");
  const textoDe = (codigo) => {
    const propio = cajas.find((x) => x.codigo.of === codigo.of);
    return propio ? textoDeLaEtiqueta(DOS_ETIQUETAS, { codigo: propio.caja, otros: cajas.filter((x) => x !== propio).map((x) => x.caja) }) : null;
  };
  const cuadro = { codigos: [codigoDe(A), codigoDe(B)], texto: unido(DOS_ETIQUETAS) };
  const sinCajas = pasoDelCuadro(null, cuadro, 0);
  assert.equal(sinCajas.paso.votos.conteo.destinatario ? Object.keys(sinCajas.paso.votos.conteo.destinatario).length : 0, 0, "sin cajas el texto no cuenta");
  const { paso } = pasoDelCuadro(null, { ...cuadro, textoDe }, 0);
  assert.equal(paso.tipo, "nueva");
  assert.deepEqual(Object.keys(paso.votos.conteo.destinatario), [JSON.stringify("ANA ROJAS")]);
});

test("una letra leída dentro del teléfono se corrige y no se inventa el 9 que falta", () => {
  assert.equal(leerEtiqueta("DESTINATARIO: ANA ROJAS\nTel 9 1234 567O\nCONTADO").telefono, "+56912345670");
  // Ocho dígitos tras «Tel» con una letra corregida: no se le antepone un 9 (sería inventado).
  assert.equal(leerEtiqueta("DESTINATARIO: ANA ROJAS\nTel 1234 567O\nCONTADO").telefono, null);
  // Ocho dígitos limpios tras «Tel», como antes: se completa con el 9.
  assert.equal(leerEtiqueta("DESTINATARIO: ANA ROJAS\nTel 1234 5678\nCONTADO").telefono, "+56912345678");
  // «123 Sur» no es un número con letras.
  assert.equal(leerEtiqueta("DESTINATARIO: ANA ROJAS\nDIRECCION: CALLE 123 Sur\nTel 912345678\nCONTADO").telefono, "+56912345678");
});

test("un cuadro con dos teléfonos no vota teléfono: repetido, el ajeno no queda firme", () => {
  const codigo = { of: "200000101", bulto: 1 };
  const dos = leerEtiqueta("DESTINATARIO: ANA ROJAS\nTel 912345678\nTel 988887777\nCONTADO");
  assert.ok(dos.dudosos.includes("telefono"));
  const v = sumarCuadro(sumarCuadro(null, codigo, dos), codigo, dos);
  const res = resultadoVotos(v);
  assert.equal(res.lectura.telefono, null);
  assert.equal(res.listo, false, "no queda «Leída» con el teléfono en duda");
  const uno = leerEtiqueta("DESTINATARIO: ANA ROJAS\nTel 912345678\nCONTADO");
  assert.equal(resultadoVotos(sumarCuadro(sumarCuadro(null, codigo, uno), codigo, uno)).lectura.telefono, "+56912345678");
});

// --------------------------- lo medido con pruebas/etiqueta-sintetica.mjs (2026-12-01)

test("un celular con un dígito de poca confianza (un brillo) no vota en ese cuadro; con confianza, sí", () => {
  const conf = (dudoso) => Array.from({ length: 9 }, (_, i) => (i === dudoso ? 0.35 : 0.9));
  const tel = (dudoso) => [{ ...r("Tel. 912345678", 40, 300), numeros: [{ texto: "912345678", confianzas: conf(dudoso) }] }];
  const dudoso = sinDigitosDudosos(tel(4));
  assert.equal(dudoso[0].texto, "Tel. ?????????", "el número entero: tapar solo el dígito dejaba 8 y se le anteponía un 9");
  assert.equal(leerEtiqueta(`DESTINATARIO: ANA SOTO\n${dudoso[0].texto}`).telefono, null);
  assert.equal(sinDigitosDudosos(tel(-1))[0].texto, "Tel. 912345678");
  // La OF impresa (no es un celular) queda como viene aunque tenga un dígito dudoso.
  const of = [{ ...r("O.F. 200000456", 40, 340), numeros: [{ texto: "200000456", confianzas: conf(3) }] }];
  assert.equal(sinDigitosDudosos(of)[0].texto, "O.F. 200000456");
});

test("un texto sin ninguna palabra de etiqueta no vota: leído con el giro equivocado, la OF dada vuelta pasaba por teléfono", () => {
  // «955000002» es 200000559 al revés: con cara de celular y firme en dos cuadros.
  const revuelto = "955000002 .S.B\nBGNEGF ZNEVN\nNPVEN";
  let votos = null;
  let actual = null;
  for (let t = 0; t < 3; t++) {
    const { paso } = pasoDelCuadro(actual, { codigos: [codigoDe("200000559")], texto: revuelto }, t * 200);
    votos = paso.votos;
    actual = { codigo: { of: "200000559", bulto: 1 }, votos, ultimoCodigo: t * 200, leida: false };
  }
  assert.equal(resultadoVotos(votos).lectura.telefono, null);
});

test("el celular impreso en grupos («+56 9 1234 5678») también se tapa entero si un grupo trae un dígito dudoso (APK 1.17.0)", () => {
  const grupos = (dudoso) => [
    {
      ...r("Tel: +56 9 1234 5678", 40, 300),
      numeros: ["+56", "9", "1234", "5678"].map((texto, k) => ({ texto, confianzas: [...texto].map((_, i) => (k === dudoso && i === 1 ? 0.3 : 0.9)) })),
    },
  ];
  assert.equal(sinDigitosDudosos(grupos(2))[0].texto, "Tel: +?? ? ???? ????");
  assert.equal(sinDigitosDudosos(grupos(-1))[0].texto, "Tel: +56 9 1234 5678");
  // Un RUT dudoso en el mismo renglón no tapa el teléfono.
  const rut = [{ ...r("RUT: 11111111-1 TELEFONO: 912345678", 40, 300), numeros: [{ texto: "11111111-1", confianzas: Array(10).fill(0.3) }, { texto: "912345678", confianzas: Array(9).fill(0.9) }] }];
  assert.equal(sinDigitosDudosos(rut)[0].texto, "RUT: 11111111-1 TELEFONO: 912345678");
});

test("con el texto leído al revés (180°), las cajas de los códigos se pasan al cuadro girado; de costado no se usan", () => {
  const cajas = [{ valor: codigoDe("200000101"), x: 100, y: 200, ancho: 420, alto: 90 }];
  assert.deepEqual(cajasEnElTexto(cajas, 0, 1080, 1920), cajas);
  assert.deepEqual(cajasEnElTexto(cajas, 180, 1080, 1920), [{ ...cajas[0], x: 1080 - 100 - 420, y: 1920 - 200 - 90 }]);
  // A 90 y 270, sin el número impreso del código a la vista, no se sabe hacia qué lado giró: sin cajas.
  assert.deepEqual(cajasEnElTexto(cajas, 90, 1080, 1920), []);
});

test("de costado (90°), vale el sentido del giro que deja el código junto a su número impreso", () => {
  const valor = codigoDe("200000101");
  const caja = { valor, x: 100, y: 200, ancho: 420, alto: 90 };
  // Girado en sentido horario, la caja del código queda en (1920 − 200 − 90, 100), de 90 × 420;
  // el número impreso va pegado a ella en el texto girado.
  const numero = r(valor, 1920 - 200 - 90 + 95, 100 + 60, 60, 300);
  const [horario] = cajasEnElTexto([caja], 90, 1080, 1920, [numero]);
  assert.deepEqual([horario.x, horario.y, horario.ancho, horario.alto], [1630, 100, 90, 420]);
  // Sin su número cerca en ninguno de los dos sentidos, no se adivina.
  assert.deepEqual(cajasEnElTexto([caja], 90, 1080, 1920, [r(valor, 10, 1800)]), []);
});

test("junto al código hay texto revuelto (la caja leída con el giro equivocado): no se toma el texto de la de al lado", () => {
  // Antes, sin palabras de etiqueta en el recorte, se usaba todo el cuadro y votaba la caja vecina, legible.
  const codigo = { x: 600, y: 100, ancho: 420, alto: 90 };
  const renglones = [
    r("NEVPN BGBERF ZNEVN NFGBQBF GRYRSBAB QRFGVANG", 600, 250, 420),
    r("DESTINATARIO: PEDRO DIAZ", 20, 250, 300),
    r("Tel. 911112222", 20, 290, 300),
  ];
  assert.ok(!textoDeLaEtiqueta(renglones, { codigo }).includes("PEDRO"));
  // Sin texto junto al código (la medida no calzó), sigue valiendo lo suyo.
  assert.ok(textoDeLaEtiqueta([r("DESTINATARIO: ANA SOTO", 20, 250, 300)], { codigo }).includes("ANA SOTO"));
});

test("el teléfono de 8 dígitos («Tel. 1234 5678», el lector le agrega el 9) también se tapa si un dígito es dudoso", () => {
  const ocho = [{ ...r("Tel. 1234 5678", 40, 300), numeros: [{ texto: "1234", confianzas: [0.9, 0.3, 0.9, 0.9] }, { texto: "5678", confianzas: [0.9, 0.9, 0.9, 0.9] }] }];
  assert.equal(sinDigitosDudosos(ocho)[0].texto, "Tel. ???? ????");
  // Una OF de 9 dígitos que no empieza con 9 no es un celular: queda como viene.
  const of = [{ ...r("O.F. 200000456", 40, 340), numeros: [{ texto: "200000456", confianzas: Array(9).fill(0.3) }] }];
  assert.equal(sinDigitosDudosos(of)[0].texto, "O.F. 200000456");
});

// ------------------------------------------- etiquetas F04 y F05 de las fotos del dueño (2026-12-03)
// «La etiqueta 04 y 05 no se leen bien»: en vivo quedaban sin nombre ni teléfono. Datos inventados con
// la forma que leyó ML Kit de esas fotos.

test("código chico en una etiqueta ancha (formato Dagoway): el recorte no deja fuera DESTINATARIO ni el nombre", () => {
  // El código mide 240 de ancho y la etiqueta ~700: «DESTINATARIO» y el nombre quedan a 1,2 códigos
  // del centro, fuera de LADO_ETIQUETA, pero dentro del ancho de la dirección, que sí entra.
  const codigo = { x: 480, y: 770, ancho: 240, alto: 60 };
  const renglones = [
    r("STARKEN", 234, 518, 147, 31),
    r("O.F. 200.000.456", 506, 627, 153, 22),
    r("92000022561467200000456001", 481, 830, 239, 21),
    r("DIRECCION: PASAJE LOS PINOS 1250 BLOCK 2 DEPTO 31, ARICA", 272, 843, 400, 23),
    r("DESTINATARIO", 271, 930, 84, 15),
    r("ANA ROJAS VERA", 279, 942, 150, 19),
    r("(+56) 912345678", 480, 949, 105, 16),
    r("REMITENTE", 271, 973, 70, 13),
    r("TIENDA DE PRUEBA SPA", 275, 992, 209, 20),
    r("(56) 56988887777", 277, 1003, 124, 21),
    r("CTA.CTE.: 951333", 798, 617, 111, 15),
  ];
  const l = leerEtiqueta(textoDeLaEtiqueta(renglones, { codigo }));
  assert.equal(l.destinatario, "ANA ROJAS VERA");
  assert.equal(l.telefono, "+56912345678");
  // Lo que queda a la derecha de todo renglón aceptado (la columna de CTA.CTE.) sigue fuera.
  assert.doesNotMatch(textoDeLaEtiqueta(renglones, { codigo }), /CTA\.CTE/);
});

test("el ancho de la etiqueta no se pasa a la caja vecina: lo que entra por el ancho no ensancha más", () => {
  const codigo = { x: 400, y: 100, ancho: 240, alto: 60 };
  const renglones = [
    r("DESTINATARIO: ANA ROJAS", 420, 200, 200, 30),
    r("Tel 912345678", 420, 240, 200, 30),
    r("CONTADO", 420, 280, 200, 30),
    // De la caja de al lado, a la izquierda: fuera del ancho de los renglones de esta.
    r("DESTINATARIO: PEDRO DIAZ", 0, 200, 300, 30),
    r("Tel 988887777", 0, 240, 300, 30),
  ];
  const texto = textoDeLaEtiqueta(renglones, { codigo });
  assert.doesNotMatch(texto, /PEDRO|988887777/);
});

test("palabras clave largas mal leídas por ML Kit (JESTINATARIO, DIRECCKÓN): la clave sale bien y el valor no se toca", async () => {
  const { conClaveBienEscrita } = await import("@/lib/encomiendas/lectura/etiqueta/claves-mal-leidas");
  assert.equal(conClaveBienEscrita("JESTINATARIO: ANA ROJAS"), "DESTINATARIO: ANA ROJAS");
  assert.equal(conClaveBienEscrita("DIRECCKÓN: POBLACION LOS PINOS 2 CALLE 1840"), "DIRECCION: POBLACION LOS PINOS 2 CALLE 1840");
  assert.equal(conClaveBienEscrita("DBSEAVACIÓN: POR PAGAR"), "OBSERVACION: POR PAGAR");
  // Lo que no es una clave mal leída queda igual: el valor, una palabra corta, una clave bien escrita.
  for (const igual of ["ANA ROJAS: JESTINATARIO", "TEL: 912345678", "DESTINATARIO: JESTINATARIO", "MARIANA: 912345678", "REFONO: 912345678"]) {
    assert.equal(conClaveBienEscrita(igual), igual);
  }
  // En la etiqueta temporal (F05) el nombre ahora se lee.
  const temporal = [
    r("DIRECCKÓN: POBLACION LOS PINOS 2 CALLE 1840, ARICA", 253, 893, 506, 51),
    r("JESTINATARIO: ANA ROJAS", 256, 955, 246, 32),
    r("TELEFONO: 912345678", 445, 969, 181, 29),
    r("POR PAGAR", 643, 1098, 169, 34),
    r("Total Monto 0.F.", 643, 1131, 134, 23),
  ];
  const l = leerEtiqueta(textoDeLaEtiqueta(temporal));
  assert.equal(l.destinatario, "ANA ROJAS");
  assert.equal(l.telefono, "+56912345678");
  assert.equal(l.porPagar, true);
});

test("dos columnas con «JESTINATARIO»: la clave se corrige antes de ordenar y no sale el remitente (revisión 2026-12-03)", () => {
  const cruzado = DOS_COLUMNAS.map((x) => (x.texto === "DESTINATARIO:" ? { ...x, texto: "JESTINATARIO:" } : x));
  const l = leerEtiqueta(textoDeLaEtiqueta(cruzado));
  assert.equal(l.destinatario, "ANA ROJAS");
  assert.equal(l.telefono, "+56912345678");
});

// ------------------------------------------- etiquetas que no se leían (terreno 2026-12-03)

test("«SULTO:» (BULTO mal leído) ya no queda de nombre del destinatario en la «REFERENCIA»", async () => {
  const { conClaveBienEscrita } = await import("@/lib/encomiendas/lectura/etiqueta/claves-mal-leidas");
  assert.equal(conClaveBienEscrita("SULTO:"), "BULTO:");
  assert.equal(conClaveBienEscrita("SULTO: 001/001"), "BULTO: 001/001");
  assert.equal(conClaveBienEscrita("SULTO 001/001"), "BULTO: 001/001");
  // Sola y sin «:» puede ser el apellido que siguió abajo; una clave bien escrita queda igual.
  for (const igual of ["BUSTO", "BULTO:", "BULTO: 001/001", "SULTO ROJAS", "FECHA:"]) assert.equal(conClaveBienEscrita(igual), igual);
  // Ordenada en dos columnas, «SULTO:» quedaba justo detrás de «DESTINATARIO:».
  const texto = textoDeLaEtiqueta([{ texto: "DESTINATARIO:" }, { texto: "SULTO:" }, { texto: "001/001" }, { texto: "REMITENTE:" }, { texto: "CALLE FALSA 123, SAN MIGUEL" }]);
  assert.notEqual(leerEtiqueta(texto).destinatario, "SULTO");
});

// La etiqueta WEB («STARKEN 1 … Sin empaque»): el remitente arriba con «REMIT.», «DIR.» y «TEL.», y
// el nombre con la referencia de la tienda pegada. Leída en el orden de ML Kit, datos inventados.
const WEB = (remit) => [
  "STARKEN 1", "#100001", "Sin empaque", "Fecha Emisión 28/11/2026", "CTA CTE", "Documento Respaldo", "Cantidad 1", "Ref 9100001",
  `${remit} TIENDA DE PRUEBA SPA - TIENDA PRUEBA`, "DIR. AVENIDA FALSA 1000, LAS CONDES, CHILE", "TEL. 56999999990", "MAIL contacto@tienda.cl",
  "CTA CTE 123456", "RUT 76123456-0", codigoDe("200000777"), "WEB", "NORMAL",
  "DIR:", "SANTA MARIA 1234 Block 2 D11", "ARICA", "DESTINATARIO:", "JUAN PEREZ REF #100001", "RUT:", "TEL:", "56912345678",
  "BULTO Nº", "1", "MINI TKT 1", "200000777", "CTA CTE", "REGIÓN Y COMUNA", "R15 ARICA", "AGENCIA DESTINO", "2 HUB ARICA", "RAMPA", "042",
].map((texto) => ({ texto }));

test("etiqueta WEB: el nombre se lee sin la referencia de la tienda y la dirección del remitente no se compara", () => {
  const antes = leerEtiqueta(unido(WEB("REMIT.")));
  assert.equal(antes.destinatario, null, "antes: «REF» hacía del nombre una clave");
  assert.match(antes.direccion ?? "", /LAS CONDES/, "antes: la del remitente se ofrecía como otra dirección");
  for (const remit of ["REMIT.", "REMIT:"]) {
    const l = leerEtiqueta(textoDeLaEtiqueta(WEB(remit)));
    assert.equal(l.destinatario, "JUAN PEREZ");
    assert.equal(l.telefono, "+56912345678");
    assert.equal(l.direccion, null, "la del destinatario quedó sola en su renglón: no se adivina");
    assert.equal(l.porPagar, false);
  }
  // «Ref 9100001» de la cabecera no es un nombre: queda igual.
  assert.match(textoDeLaEtiqueta(WEB("REMIT.")), /^Ref 9100001$/m);
});
