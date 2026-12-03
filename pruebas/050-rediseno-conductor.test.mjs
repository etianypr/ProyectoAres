// Spec 050: el rediseño de la app del conductor. Lo que cambia de lógica (constitución III):
//   · las alturas de la hoja, medidas con el alto visible (el V2430 muestra ~775 px, no 844): dos
//     como antes del rediseño, y la alta solo donde antes había pantalla completa;
//   · «Cargar guía» resuelve todos los lugares en duda: cuáles cuentan y cuándo la app vuelve a
//     abrir en «Listo» (sin ruta y con alguno pendiente).
// Sin red ni base: funciones puras. Calles reales con números inventados.
import test from "node:test";
import assert from "node:assert/strict";

const { alturasHoja, nivelesDe, nivelMasCercano, nivelAlSoltar, nivelAlTocar, ocultoBajoElBorde, ALTO_BAJA, FRACCION_ABIERTA, MAPA_SOBRE_ALTA } = await import(
  "@/app/(conductor)/conductor/encomiendas/_hooks/alturas-hoja"
);
const { lugarPorResolver, vuelveAListo } = await import("@/lib/encomiendas/problemas");

test("hoja: abierta, lo que queda bajo el borde va de relleno al final del contenido", () => {
  // La hoja mide la alta y baja con translateY: en el V2430 (775 visibles), abierta deja 102 px
  // fuera de la pantalla, y sin ese relleno el botón de «Recalcular ruta» no se alcanzaba.
  const a = alturasHoja(775);
  assert.equal(ocultoBajoElBorde(a, "media"), 707 - 605);
  assert.equal(ocultoBajoElBorde(a, "alta"), 0);
  assert.ok(ocultoBajoElBorde(a, "baja") > ocultoBajoElBorde(a, "media"));
});

test("las alturas: cerrada 184, abierta al 78 % como antes y alta deja ver 68 px de mapa", () => {
  assert.equal(FRACCION_ABIERTA, 0.78);
  assert.deepEqual(alturasHoja(844), { baja: ALTO_BAJA, media: 658, alta: 844 - MAPA_SOBRE_ALTA });
  // El V2430: la alta se achica con la pantalla, no tapa el mapa entero.
  assert.deepEqual(alturasHoja(775), { baja: ALTO_BAJA, media: 605, alta: 707 });
  // Con el teclado abierto la ventana se achica: la abierta nunca pasa a la alta.
  const chica = alturasHoja(420);
  assert.equal(chica.alta, 352);
  assert.equal(chica.media, 328);
  assert.ok(chica.baja <= chica.media && chica.media <= chica.alta);
});

test("la cerrada es la cabecera medida: la parada con su foto, OF, pago y botones (dueño, 2026-11-30)", () => {
  assert.deepEqual(alturasHoja(844, 236), { baja: 236, media: 658, alta: 776 });
  // Una cabecera más alta que la abierta: la abierta no queda por debajo de la cerrada.
  const grande = alturasHoja(844, 700);
  assert.equal(grande.baja, 700);
  assert.equal(grande.media, 700);
});

test("dos alturas: cerrada ↔ abierta; con una vista encima (lo que era pantalla completa), cerrada ↔ alta", () => {
  assert.deepEqual(nivelesDe(false), ["baja", "media"]);
  assert.deepEqual(nivelesDe(true), ["baja", "alta"]);
});

test("al soltar, la hoja se asienta en la altura más cercana de las que valen", () => {
  const a = alturasHoja(844);
  const sinVista = nivelesDe(false);
  assert.equal(nivelMasCercano(200, a, sinVista), "baja");
  assert.equal(nivelMasCercano(400, a, sinVista), "baja");
  assert.equal(nivelMasCercano(500, a, sinVista), "media");
  // Sin vista, ni arrastrada hasta arriba llega a la alta.
  assert.equal(nivelMasCercano(800, a, sinVista), "media");
  assert.equal(nivelMasCercano(700, a, nivelesDe(true)), "alta");
});

test("al soltar: más de 40 px de arrastre cambia de altura; menos, vuelve a donde estaba", () => {
  const sinVista = nivelesDe(false);
  const conVista = nivelesDe(true);
  // Sin vista: abierta ↔ cerrada, nunca la alta.
  assert.equal(nivelAlSoltar("media", 100, sinVista), "baja");
  assert.equal(nivelAlSoltar("baja", -76, sinVista), "media");
  assert.equal(nivelAlSoltar("baja", -576, sinVista), "media");
  // Con Editar pedido encima: alta ↔ cerrada (bajarla deja ver la parada).
  assert.equal(nivelAlSoltar("alta", 76, conVista), "baja");
  assert.equal(nivelAlSoltar("baja", -76, conVista), "alta");
  // Un arrastre corto vuelve a donde estaba; en el tope no hay a dónde ir.
  assert.equal(nivelAlSoltar("media", 30, sinVista), "media");
  assert.equal(nivelAlSoltar("baja", 120, sinVista), "baja");
  // Venía de una altura que ya no vale (se cerró la vista estando en la alta): a la cerrada.
  assert.equal(nivelAlSoltar("alta", 10, sinVista), "baja");
});

test("el tirador con un toque alterna entre las dos alturas que valen", () => {
  assert.equal(nivelAlTocar("baja", nivelesDe(false)), "media");
  assert.equal(nivelAlTocar("media", nivelesDe(false)), "baja");
  assert.equal(nivelAlTocar("baja", nivelesDe(true)), "alta");
  assert.equal(nivelAlTocar("alta", nivelesDe(true)), "baja");
});

const pedido = (extra) => ({ resultado: "pendiente", lat: -18.47, lng: -70.3, problemas: [], ...extra });
const OPCION = { direccion: "Pasaje 1 1460", detalle: null, lat: -18.45, lng: -70.28 };

test("cuentan como lugar por resolver: sin ubicar, calle repetida y solo la calle", () => {
  assert.equal(lugarPorResolver(pedido({ lat: null, lng: null })), true);
  assert.equal(lugarPorResolver(pedido({ problemas: [{ tipo: "calle_repetida", opciones: [OPCION] }] })), true);
  assert.equal(lugarPorResolver(pedido({ problemas: [{ tipo: "solo_calle", opciones: [OPCION] }] })), true);
});

test("no cuentan: la lejana, el horario, lo ya cerrado y lo ubicado", () => {
  assert.equal(lugarPorResolver(pedido({ problemas: [{ tipo: "lejana", texto: "Queda a 3,2 km del resto" }] })), false);
  assert.equal(lugarPorResolver(pedido({ problemas: [{ tipo: "horario", texto: "No alcanza su horario" }] })), false);
  assert.equal(lugarPorResolver(pedido({ resultado: "entregado", lat: null, lng: null })), false);
  assert.equal(lugarPorResolver(pedido()), false);
});

test("vuelve a «Listo» solo sin ruta y con algún lugar por resolver", () => {
  const enDuda = pedido({ problemas: [{ tipo: "calle_repetida", opciones: [OPCION] }] });
  assert.equal(vuelveAListo([pedido(), enDuda], false), true);
  // Con ruta ya armada no se vuelve a la guía (el reparto no muestra ⚠ de dirección).
  assert.equal(vuelveAListo([pedido(), enDuda], true), false);
  assert.equal(vuelveAListo([pedido(), pedido()], false), false);
  assert.equal(vuelveAListo([], false), false);
});

// Día finalizado (D2): el tiempo en ruta va de «Iniciar ruta» a la última entrega marcada.
const { tiempoEnRuta, horaCorta } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/tiempo-en-ruta");
const cerrado = (resultado, hora) => ({ resultado, horaResultado: hora });

test("tiempo en ruta: de «Iniciar ruta» a la última entregada, con las dos horas", () => {
  const salida = "2026-11-30T12:05:00.000Z"; // 09:05 en Chile (verano, UTC−3)
  const t = tiempoEnRuta(salida, [
    cerrado("entregado", "2026-11-30T13:00:00.000Z"),
    cerrado("entregado", "2026-11-30T16:17:00.000Z"),
    // Un no entregado después de la última entrega no la corre.
    cerrado("no_entregado", "2026-11-30T16:40:00.000Z"),
    cerrado("pendiente", null),
  ]);
  assert.equal(t.segundos, (4 * 60 + 12) * 60);
  assert.equal(horaCorta(t.salida), "09:05");
  assert.equal(horaCorta(t.ultima), "13:17");
});

test("tiempo en ruta: sin entregas, hasta el último marcado; sin salida o sin nada cerrado, no hay", () => {
  const salida = "2026-11-30T12:00:00.000Z";
  assert.equal(tiempoEnRuta(salida, [cerrado("no_entregado", "2026-11-30T12:30:00.000Z")]).segundos, 30 * 60);
  assert.equal(tiempoEnRuta(null, [cerrado("entregado", "2026-11-30T12:30:00.000Z")]), null);
  assert.equal(tiempoEnRuta(salida, [cerrado("pendiente", null)]), null);
  // Una hora anterior a la salida (reloj corrido) no da un tiempo negativo.
  assert.equal(tiempoEnRuta(salida, [cerrado("entregado", "2026-11-30T11:00:00.000Z")]), null);
});

test("tiempo en ruta: un resultado cambiado después de cerrar la ruta no lo alarga", () => {
  const salida = "2026-11-30T12:00:00.000Z";
  const cierre = "2026-11-30T15:00:08.000Z";
  // Se pasó un «no entregado» a entregado 20 min después de cerrar: su hora es la del cambio.
  const t = tiempoEnRuta(salida, [cerrado("entregado", "2026-11-30T15:00:00.000Z"), cerrado("entregado", "2026-11-30T15:20:00.000Z")], cierre);
  assert.equal(horaCorta(t.ultima), "12:00");
  assert.equal(t.segundos, 3 * 3600 + 8);
});

// Animaciones (dueño, 2026-12-01): los números del cierre cuentan hasta su valor.
const { cuentaEn } = await import("@/app/(conductor)/conductor/encomiendas/_hooks/use-cuenta");
test("la cuenta llega exacta a su valor, sin pasarse y sin bajar", () => {
  assert.equal(cuentaEn(0, 53), 0);
  assert.equal(cuentaEn(1, 53), 53);
  assert.equal(cuentaEn(1.4, 53), 53, "después del tiempo queda en el valor");
  let antes = 0;
  for (let t = 0; t <= 1; t += 0.05) {
    const v = cuentaEn(t, 25_000);
    assert.ok(v >= antes && v <= 25_000);
    antes = v;
  }
  // Curva de llegada: a la mitad del tiempo ya va en ~88 % (easeOutCubic).
  assert.equal(cuentaEn(0.5, 100), 88);
});
