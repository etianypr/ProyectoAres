// Una pila de cajas inventadas y su paso por la cámara del escáner en vivo, cuadro por cuadro,
// como los entrega la APK 1.17.0: renglones y códigos con su caja, en píxeles del cuadro derecho
// (1080 × 1920). Para medir las lecturas sin teléfono (dueño, 2026-12-01: «itera los escáneres
// por si están bien hechos y dan las mejores lecturas»): `scripts/medir-lectura.mjs`. Nombres,
// teléfonos, montos y OF inventados; calles reales de Arica con números inventados.
//
// Los errores son los que se vieron en terreno o en Diagnóstico: dígitos parecidos (casi siempre
// con poca confianza), un dígito del teléfono que sale mal en muchos cuadros (un brillo), letras
// del nombre leídas como números, renglones que no se leen, cuadros movidos sin código, la caja
// siguiente entrando al cuadro y cajas al revés (el texto sale ilegible si no se gira).
//
// `pasarPila` hace lo mismo que `use-escaner-vivo.ts` con cada cuadro, sin pantalla ni base: el
// texto por posición (posicion.ts), `pasoDelCuadro`, el giro, cerrar con lo firme (la foto llega
// con el cuadro siguiente) y la regla de `aplicarLecturaEtiqueta` para lo ya guardado. Si el hook
// cambia, esto cambia con él.
import { azar } from "./barrido-sintetico.mjs";

const { textoDeLaEtiqueta, codigosConCaja, sinDigitosDudosos, cajasEnElTexto, juntarNumerosPartidos } = await import("@/lib/encomiendas/lectura/etiqueta/posicion");
const { pasoDelCuadro, siguienteGiro, soloLoFirme, claveEtiqueta, textoParaGirar, GIRO_INICIAL, VISTOS_INICIAL } = await import("@/lib/encomiendas/lectura/etiqueta/sesion-viva");
const { resultadoVotos } = await import("@/lib/encomiendas/lectura/etiqueta/votos");

const NOMBRES = ["ANA SOTO", "PEDRO ROJAS", "MARIA GONZALEZ", "LUIS MUNOZ", "CARLA DIAZ", "JUAN TAPIA", "ROSA VERA", "DIEGO CASTRO", "SOFIA PIZARRO", "TOMAS ARAYA"];
const CALLES = ["AVENIDA SANTA MARIA", "PASAJE LOS PINOS", "21 DE MAYO", "BOLOGNESI", "AV DIEGO PORTALES", "SOTOMAYOR", "CAPITAN AVALOS", "LINDEROS"];
const TIENDAS = ["TIENDA DE PRUEBA SPA", "COMERCIAL EJEMPLO LTDA"];
const FORMATOS = ["normal", "normal", "contado", "lion", "temporal"];

/** Lo que ML Kit confunde con cada dígito (terreno: 0/9, 9/3; nómina: 8/0). */
const PARECIDO = { 0: "98", 1: "7", 2: "7", 3: "8", 4: "1", 5: "6", 6: "5", 7: "1", 8: "03", 9: "38" };
const LETRA_NUMERO = { O: "0", I: "1", S: "5", B: "8" };

const ALTO = 30;
const PASO_RENGLON = 44;
/** La caja del código dentro de la etiqueta: ~420 px de ancho a la distancia de siempre. */
const CODIGO = { x: 60, y: 60, ancho: 420, alto: 90 };

const pesos = (n) => `$ ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const codigoDe = (of, bulto) => `9200002256${String(1000 + (Number(of) % 9000)).padStart(4, "0")}${of.padStart(9, "0")}${String(bulto).padStart(3, "0")}`;

/** La pila del día: cajas de la misma serie de OF, algunas con dos bultos (vienen seguidas). */
export function pilaInventada(n = 40, semilla = 28, { desde = 200000300, costado = 0 } = {}) {
  const r = azar(semilla);
  const cajas = [];
  let of = desde;
  while (cajas.length < n) {
    of += 1 + Math.floor(r() * 30);
    const bultos = r() < 0.15 ? 2 : 1;
    const formato = FORMATOS[Math.floor(r() * FORMATOS.length)];
    const nombre = NOMBRES[Math.floor(r() * NOMBRES.length)];
    const movil = `9${String(10000000 + Math.floor(r() * 89999999))}`;
    const porPagar = formato === "temporal" ? true : formato === "lion" || formato === "contado" ? false : r() < 0.5;
    const monto = porPagar && formato !== "temporal" ? 1000 * (2 + Math.floor(r() * 40)) + (r() < 0.5 ? 990 : 500) : null;
    const direccion = `${CALLES[Math.floor(r() * CALLES.length)]} ${100 + Math.floor(r() * 3800)}, ARICA`;
    const estiloTel = Math.floor(r() * 3);
    // Un brillo sobre el teléfono: el mismo dígito sale mal en muchos cuadros (con poca
    // confianza casi siempre; a veces seguro, y eso no se ve).
    const brillo = r() < 0.12 ? { pos: 1 + Math.floor(r() * 8), seguro: r() < 0.3 } : null;
    const alReves = r() < 0.15;
    // `costado`: la caja de lado (90°). Sin esto no se pide ningún número más: las pilas de
    // siempre no cambian.
    const giroCaja = costado > 0 && r() < costado ? 90 : alReves ? 180 : 0;
    const datos = { of: String(of), bultos, formato, nombre, movil, porPagar, monto, direccion, estiloTel, brillo, alReves, giroCaja };
    for (let b = 1; b <= bultos && cajas.length < n; b++) cajas.push({ ...datos, bulto: b, codigo: codigoDe(String(of), b), renglones: renglonesDe(datos, b) });
  }
  return cajas;
}

/** Los renglones de una etiqueta, en coordenadas de la etiqueta (560 × 840). */
function renglonesDe(d, bulto) {
  const tel = d.estiloTel === 0 ? `Tel. ${d.movil}` : d.estiloTel === 1 ? `Tel: +56 ${d.movil[0]} ${d.movil.slice(1, 5)} ${d.movil.slice(5)}` : `TELEFONO: ${d.movil}`;
  const lineas = [];
  let y = 10;
  const poner = (texto, tipo = null, x = 40) => {
    // Desde dónde empieza el número de teléfono en el renglón (el brillo cae ahí, no en el RUT).
    const inicioTel = tipo !== "tel" ? -1 : texto.includes("+56") ? texto.indexOf("+56") + 4 : texto.lastIndexOf(d.movil);
    lineas.push({ texto, tipo, inicioTel, x, y, ancho: Math.min(500, texto.length * 15), alto: ALTO });
    y += PASO_RENGLON;
  };
  if (d.formato === "temporal") {
    poner("starken");
    poner(`REMITENTE: ${TIENDAS[Number(d.of) % TIENDAS.length]}`);
    poner(`TELEFONO: 9${d.movil.slice(1).split("").reverse().join("")}`, "telRemitente");
    y = CODIGO.y + CODIGO.alto + 10;
    poner(codigoDe(d.of, bulto), "codigo");
    poner(`DIRECCIÓN: ${d.direccion}`, "dir");
    poner(`BULTO N° ${String(bulto).padStart(3, "0")}/${String(d.bultos).padStart(3, "0")}`);
    poner(`DESTINATARIO: ${d.nombre} .`, "nombre");
    poner(`RUT: 11111111-1 TELEFONO: ${d.movil}`, "tel");
    poner(`O.F. ${d.of}`, "of");
    poner("POR PAGAR");
    poner("Total Monto O.F.");
    poner("R15 ARICA DOMICILIO");
    return lineas;
  }
  poner(d.formato === "lion" ? "LION x starken" : "starken");
  y = CODIGO.y + CODIGO.alto + 10;
  poner(codigoDe(d.of, bulto), "codigo");
  poner(`DESTINATARIO: ${d.nombre}`, "nombre");
  poner(tel, "tel");
  poner(`DIRECCIÓN: ${d.direccion}`, "dir");
  if (d.formato === "lion") poner("CTA CTE: 123456");
  else {
    poner(d.porPagar ? "POR PAGAR" : "CONTADO");
    poner(`Total Monto O.F. ${pesos(d.monto ?? 4500)}`, "monto");
    poner(`O.F. ${d.of}`, "of");
  }
  poner(`Bulto N° ${String(bulto).padStart(3, "0")}/${String(d.bultos).padStart(3, "0")}`);
  poner("R15 ARICA DOMICILIO");
  return lineas;
}

/** Lo que debería quedar en el pedido. */
export function verdadDe(caja) {
  return {
    destinatario: caja.nombre,
    telefono: `+56${caja.movil}`,
    porPagar: caja.porPagar,
    montoPorPagar: caja.porPagar ? caja.monto : null,
  };
}

/** Un renglón leído en un cuadro: dígitos parecidos (con su confianza), el brillo del teléfono
 *  y letras del nombre como números. `numeros`: las palabras de ≥ 7 dígitos con la confianza de
 *  cada carácter, como las manda la APK. */
function leerRenglon(l, caja, r, ruido) {
  let texto = "";
  const confianzas = [];
  let digito = 0;
  for (const [k, ch] of [...l.texto].entries()) {
    if (/\d/.test(ch)) {
      const esTel = l.tipo === "tel" && k >= l.inicioTel;
      if (esTel) digito++;
      // El brillo nunca en el 9 del celular: ese error deja el número sin leer, no equivocado.
      if (esTel && caja.brillo && digito === caja.brillo.pos + 1 && r() < ruido.brillo) {
        const otro = PARECIDO[ch][0];
        texto += otro;
        confianzas.push(caja.brillo.seguro ? 0.75 + r() * 0.2 : 0.3 + r() * 0.15);
      } else if ((esTel || l.tipo === "monto" || l.tipo === "of" || l.tipo === "codigo") && r() < ruido.digito) {
        const otros = PARECIDO[ch];
        texto += otros[Math.floor(r() * otros.length)];
        confianzas.push(r() < 0.8 ? 0.3 + r() * 0.2 : 0.6 + r() * 0.3);
      } else {
        texto += ch;
        confianzas.push(0.75 + r() * 0.24);
      }
    } else if (l.tipo === "nombre" && LETRA_NUMERO[ch] && r() < ruido.letra) {
      texto += LETRA_NUMERO[ch];
      confianzas.push(0.5);
    } else {
      texto += ch;
      confianzas.push(0.9);
    }
  }
  // Como LectorCuadros.numerosLargos: en un renglón con 7 dígitos o más, cada palabra con dígitos
  // (APK 1.17.0); una anterior, solo las de 7 o más.
  const numeros = [];
  let i = 0;
  const enElRenglon = texto.replace(/\D/g, "").length;
  for (const palabra of texto.split(" ")) {
    const solo = palabra.replace(/\D/g, "").length;
    if (enElRenglon >= 7 && (ruido.grupos ? solo > 0 : solo >= 7)) numeros.push({ texto: palabra, confianzas: confianzas.slice(i, i + palabra.length) });
    i += palabra.length + 1;
  }
  return { texto, numeros };
}

/** Lo que se lee del texto de una caja con el giro equivocado: letras y números revueltos, sin
 *  ninguna palabra de la etiqueta (como el texto al revés de ML Kit). */
const revuelto = (t) =>
  t
    .split("")
    .reverse()
    .map((c) => (/[A-Z]/i.test(c) ? String.fromCharCode(((c.toUpperCase().charCodeAt(0) - 65 + 13) % 26) + 65) : c))
    .join("");

/** El código mal leído (dueño, 2026-12-03: «me decía que no existía una OF inventada, con ciertos
 *  parecidos a la que se leyó»): 1 o 2 dígitos cambiados en la OF o el bulto. `variante` 0 es la
 *  mala lectura de siempre de esa caja (un reflejo o el moiré de una pantalla la repiten). */
function codigoMalLeido(codigo, variante) {
  const r = azar(Number(codigo.slice(14, 23)) * 31 + variante);
  const d = codigo.split("");
  const cambios = r() < 0.6 ? 1 : 2;
  for (let k = 0; k < cambios; k++) {
    const pos = 14 + Math.floor(r() * 12);
    d[pos] = String((Number(d[pos]) + 1 + Math.floor(r() * 9)) % 10);
  }
  return d.join("");
}

/** El paso de la pila por la cámara: por caja, entre 6 y 20 cuadros a la vista; entre una y otra,
 *  a veces cuadros movidos sin nada y a veces las dos cajas en el cuadro. `ruido`: probabilidades
 *  por cuadro (`codigoMal`: el código sale mal leído, solo o junto al bueno; `codigoMalRepite`: es
 *  la misma mala lectura de esa caja). Devuelve funciones que arman cada cuadro según el giro con
 *  que se lee el texto. `deCerca`: cuadros que se agregan por caja con la cámara acercada al bloque del
 *  destinatario (dueño, 2026-12-03: «acerco y sigue sin leerlo»): solo su nombre, su teléfono y su
 *  dirección, al doble de tamaño, sin el código ni la OF impresa a la vista. `ruido.telLejos`: de lejos
 *  el teléfono no se lee (letra chica) con esa probabilidad por cuadro. */
export function pasarPorCamara(cajas, { semilla = 5, msPorCuadro = 160, ruido: r0 = {}, sinCajas = false, alLado = 0, deCerca = 0 } = {}) {
  const ruido = { digito: 0.025, letra: 0.01, renglon: 0.08, sinCodigo: 0.15, dosCajas: 0.5, brillo: 0.4, grupos: !sinCajas, codigoMal: 0, codigoMalRepite: 0.5, telLejos: 0, ...r0 };
  const r = azar(semilla);
  const cuadros = [];
  let ms = 0;
  const pieza = (i, dx, dy, codigo) => ({ i, dx, dy, codigo });
  cajas.forEach((caja, i) => {
    const x0 = 200 + Math.floor(r() * 200);
    const y0 = 500 + Math.floor(r() * 300);
    const vista = 6 + Math.floor(r() * 15);
    // `alLado`: la caja anterior (ya leída) sigue a la vista al lado mientras se lee esta.
    const alLadoEsta = alLado > 0 && i > 0 && r() < alLado;
    for (let k = 0; k < vista; k++) {
      const piezas = [pieza(i, x0 + Math.round((r() - 0.5) * 16), y0 + Math.round((r() - 0.5) * 16), r() > ruido.sinCodigo)];
      if (alLadoEsta) piezas.push(pieza(i - 1, x0 - 600, y0 + 40, r() < 0.7));
      cuadros.push({ ms: (ms += msPorCuadro), piezas });
    }
    // La cámara acercada al teléfono, sin código ni OF impresa (sin pedir números al azar: con
    // `deCerca` en 0 las pilas de siempre no cambian).
    for (let k = 0; k < deCerca; k++) cuadros.push({ ms: (ms += msPorCuadro), piezas: [{ i, dx: x0 - 300, dy: y0 - 400, codigo: false, cerca: true }] });
    if (i + 1 >= cajas.length) return;
    if (r() < ruido.dosCajas) {
      // La caja siguiente entra por abajo mientras esta sale por arriba.
      for (let k = 0; k < 2; k++) {
        cuadros.push({
          ms: (ms += msPorCuadro),
          piezas: [pieza(i, x0, y0 - 450 - 150 * k, r() < 0.6), pieza(i + 1, x0, y0 + 900 - 250 * k, r() < 0.6)],
        });
      }
    } else {
      const movidos = Math.floor(r() * 3);
      for (let k = 0; k < movidos; k++) cuadros.push({ ms: (ms += msPorCuadro), piezas: [] });
    }
  });
  // Cada cuadro se arma con su propio azar, igual para cualquier giro (para comparar reglas).
  return cuadros.map((c, n) => ({
    ms: c.ms,
    piezas: c.piezas,
    armar: (giro) => {
      const rr = azar(semilla * 7919 + n);
      const renglones = [];
      const codigos = [];
      const cajasCodigos = [];
      for (const p of c.piezas) {
        const caja = cajas[p.i];
        if (p.codigo) {
          const cc = { valor: caja.codigo, x: p.dx + CODIGO.x, y: p.dy + CODIGO.y, ancho: CODIGO.ancho, alto: CODIGO.alto };
          if (cc.y >= 0 && cc.y + cc.alto <= 1920) {
            // Sin `codigoMal` no se pide ningún número más: las pilas de siempre no cambian.
            const mal = ruido.codigoMal > 0 && rr() < ruido.codigoMal ? codigoMalLeido(caja.codigo, rr() < ruido.codigoMalRepite ? 0 : 1 + Math.floor(rr() * 1000)) : null;
            const tambienElBueno = mal == null || rr() < 0.5;
            if (tambienElBueno) {
              codigos.push(caja.codigo);
              cajasCodigos.push(cc);
            }
            if (mal) {
              codigos.push(mal);
              cajasCodigos.push({ ...cc, valor: mal });
            }
          }
        }
        const derecha = (caja.giroCaja ?? (caja.alReves ? 180 : 0)) === giro;
        for (const l of caja.renglones) {
          // De cerca, solo el bloque del destinatario, al doble de tamaño.
          if (p.cerca && !CERCA.has(l.tipo)) continue;
          const k = p.cerca ? 2 : 1;
          const y = p.dy + k * l.y;
          if (y < 0 || y + k * l.alto > 1920 || rr() < (p.codigo || p.cerca ? ruido.renglon : 0.3)) continue;
          if (ruido.telLejos > 0 && l.tipo === "tel" && !p.cerca && rr() < ruido.telLejos) continue;
          const { texto, numeros } = leerRenglon(l, caja, rr, ruido);
          // Con el texto leído girado, ML Kit da los renglones en el cuadro girado (los códigos, en el derecho).
          const enGiro = cajaGirada({ x: p.dx + k * l.x, y, ancho: k * l.ancho, alto: k * l.alto }, giro);
          renglones.push({ texto: derecha ? texto : revuelto(texto), ...enGiro, ...(derecha && numeros.length ? { numeros } : {}) });
        }
      }
      // Una APK anterior a la 1.17.0 no manda la caja de cada código.
      return { codigos, ...(sinCajas ? {} : { cajasCodigos }), renglones, ...(giro ? { giroTexto: giro } : {}), ancho: 1080, alto: 1920 };
    },
  }));
}

/** Lo que se ve con la cámara acercada al teléfono. */
const CERCA = new Set(["nombre", "tel", "dir"]);

/** Una caja del cuadro derecho (1080 × 1920) en el cuadro girado `giro`. */
function cajaGirada(c, giro) {
  if (giro === 180) return { x: 1080 - c.x - c.ancho, y: 1920 - c.y - c.alto, ancho: c.ancho, alto: c.alto };
  if (giro === 90) return { x: 1920 - c.y - c.alto, y: c.x, ancho: c.alto, alto: c.ancho };
  if (giro === 270) return { x: c.y, y: 1080 - c.x - c.ancho, ancho: c.alto, alto: c.ancho };
  return c;
}

const iguales = (a, b) => a === b || (typeof a === "string" && typeof b === "string" && a.replace(/\W/g, "") === b.replace(/\W/g, ""));

/** Lo que haría el escáner en vivo con la pila: cada cuadro como `alCuadro` de use-escaner-vivo.
 *  `prepararCuadro`: para probar un cambio del lado web antes de leer (p. ej. la confianza de los
 *  dígitos). Devuelve lo guardado por caja y las cifras. */
export function pasarPila(cajas, cuadros, { prepararCuadro = (c) => c, girar = siguienteGiro } = {}) {
  const pedidos = new Map(cajas.map((c) => [c.of, { nombre: "", telefono: "", porPagar: null, montoPorPagar: null }]));
  const leidas = new Set();
  const visto = new Map(); // clave → { primerCuadro, leidaEn }
  // El primer cuadro en que se vio el código de cada caja: «cuadros a Leída» se cuenta desde ahí y
  // no desde que se abrió (con la confirmación se abre 1 a 3 cuadros después; revisión 2026-12-03).
  const primeraVista = new Map();
  cuadros.forEach((c, n) => {
    for (const p of c.piezas) {
      const clave = claveEtiqueta({ of: cajas[p.i].of, bulto: cajas[p.i].bulto });
      if (p.codigo && !primeraVista.has(clave)) primeraVista.set(clave, n);
    }
  });
  let actual = null;
  let giro = GIRO_INICIAL;
  let pendientes = [];
  let vistos = VISTOS_INICIAL;
  const malAbiertas = { inventada: 0, otraCaja: 0 };

  const guardar = (e, votos = e.votos) => {
    const resultado = votos ? resultadoVotos(votos) : null;
    if (!resultado) return;
    const firmes = soloLoFirme(resultado);
    const p = pedidos.get(e.codigo.of);
    if (!p) return;
    // La regla de aplicarLecturaEtiqueta (almacen/carga.ts) para lo ya guardado.
    const conf = resultado.ofConfirmada === true;
    p.nombre = (conf && firmes.destinatario) || p.nombre || firmes.destinatario || "";
    p.telefono = (conf && firmes.telefono) || p.telefono || firmes.telefono || "";
    const manda = (v) => v == null || conf;
    const porPagar = firmes.porPagar != null && manda(p.porPagar) ? firmes.porPagar : p.porPagar;
    const montoNuevo = firmes.porPagar === true ? firmes.montoPorPagar : null;
    p.montoPorPagar = porPagar !== true ? null : (montoNuevo != null && manda(p.montoPorPagar) ? montoNuevo : p.montoPorPagar) ?? montoNuevo ?? null;
    p.porPagar = porPagar;
  };
  const cerrar = (e, completa, n) => {
    if (e.leida || e.aMedias) return;
    if (completa) e.leida = true;
    else e.aMedias = true;
    if (completa) {
      leidas.add(claveEtiqueta(e.codigo));
      const v = visto.get(claveEtiqueta(e.codigo));
      if (v && v.leidaEn == null) v.leidaEn = n;
      // La foto la entrega el cuadro siguiente; se guarda lo firme del momento en que sonó.
      pendientes.push({ e, votos: e.votos });
    } else guardar(e);
  };

  cuadros.forEach((cuadro, n) => {
    const crudo = prepararCuadro(cuadro.armar(giro.giro));
    const c = { ...crudo, renglones: sinDigitosDudosos(juntarNumerosPartidos(crudo.renglones)) };
    const ahora = cuadro.ms;
    const texto = textoDeLaEtiqueta(c.renglones);
    const conCajas = codigosConCaja(cajasEnElTexto(c.cajasCodigos, c.giroTexto, c.ancho, c.alto, c.renglones));
    const textoDe = conCajas.length
      ? (codigo) => {
          const propio = conCajas.find((x) => x.codigo.of === codigo.of && x.codigo.bulto === codigo.bulto);
          if (!propio) return null;
          return textoDeLaEtiqueta(c.renglones, { codigo: propio.caja, otros: conCajas.filter((x) => x !== propio).map((x) => x.caja) });
        }
      : undefined;
    const r = pasoDelCuadro(actual, { codigos: c.codigos, texto, textoDe }, ahora, null, leidas, vistos);
    const { paso, conCodigo } = r;
    vistos = r.vistos;
    giro = girar(giro, conCodigo, textoParaGirar(paso, actual, texto, textoDe, r.pendiente));
    if (paso.tipo === "salio" && actual) cerrar(actual, false, n);
    else if (paso.tipo === "nueva") {
      // Abierta por un código mal leído: ninguna caja a la vista tiene ese código. En la app, si su
      // OF no está en el día, pausa con «No está en los pedidos de hoy»; si es la de otra caja, le
      // cuenta un bulto que no se escaneó.
      const enVista = new Set(cuadro.piezas.map((p) => claveEtiqueta({ of: cajas[p.i].of, bulto: cajas[p.i].bulto })));
      if (!enVista.has(claveEtiqueta(paso.codigo))) {
        if (cajas.some((x) => claveEtiqueta({ of: x.of, bulto: x.bulto }) === claveEtiqueta(paso.codigo))) malAbiertas.otraCaja++;
        else malAbiertas.inventada++;
      }
      if (actual && !actual.leida) cerrar(actual, false, n);
      const clave = claveEtiqueta(paso.codigo);
      if (!visto.has(clave)) visto.set(clave, { primerCuadro: primeraVista.get(clave) ?? n, leidaEn: null });
      actual = { codigo: paso.codigo, votos: paso.votos, ultimoCodigo: ahora, leida: leidas.has(clave) };
    } else if (paso.tipo === "sumar" && actual) {
      actual.votos = paso.votos;
      if (paso.conCodigo || paso.ancla) {
        actual.ultimoCodigo = ahora;
        actual.aMedias = false;
      }
      if (!actual.leida && paso.listo) cerrar(actual, true, n);
    }
    // La foto del cuadro: lo leído hasta acá se guarda.
    const listos = pendientes;
    pendientes = [];
    for (const p of listos) guardar(p.e, p.votos);
  });
  for (const p of pendientes) guardar(p.e, p.votos);
  if (actual && !actual.leida && !actual.aMedias) guardar(actual);

  // Cifras.
  const cifras = { cajas: cajas.length, completas: 0, nunca: 0, malAbiertas, cuadrosALeida: [], equivocados: { destinatario: 0, telefono: 0, porPagar: 0, montoPorPagar: 0 }, faltan: { destinatario: 0, telefono: 0, porPagar: 0, montoPorPagar: 0 } };
  for (const caja of cajas) {
    const v = visto.get(claveEtiqueta({ of: caja.of, bulto: caja.bulto }));
    if (!v) cifras.nunca++;
    else if (v.leidaEn != null) {
      cifras.completas++;
      cifras.cuadrosALeida.push(v.leidaEn - v.primerCuadro + 1);
    }
  }
  for (const [of, p] of pedidos) {
    const verdad = verdadDe(cajas.find((c) => c.of === of));
    for (const campo of Object.keys(cifras.equivocados)) {
      const guardado = p[campo === "destinatario" ? "nombre" : campo];
      const vacio = guardado == null || guardado === "";
      if (vacio) {
        if (verdad[campo] != null) cifras.faltan[campo]++;
      } else if (!iguales(guardado, verdad[campo])) cifras.equivocados[campo]++;
    }
  }
  return { pedidos, cifras, visto };
}
