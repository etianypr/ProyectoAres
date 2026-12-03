// El escáner en vivo de etiquetas (spec 028), cuadro a cuadro: qué hacer con cada uno. Puro.
// Salió de use-escaner-vivo.ts (fotos del dueño, 2026-11-25) para probarlo con cuadros
// inventados; el hook guarda, suena y muestra.
//
//   · Una etiqueta es su OF y su bulto: el bulto 2 de la misma OF es otra caja y se cuenta
//     (antes se tomaba por la misma etiqueta y nunca sumaba).
//   · Con dos cajas en el cuadro, se sigue con la que ya se estaba leyendo; ya completa, pasa a
//     la otra (dueño, 2026-12-01: «no leía todas las etiquetas cuando aparecían nuevas»: la
//     caja leída seguía a la vista y la nueva nunca se abría).
//   · El texto de un cuadro con dos OF distintas no cuenta: no se sabe de cuál es.
//   · Un cuadro sin código cuenta para la etiqueta si su código se vio hace menos de
//     CONTINUIDAD_MS (ML Kit no lee el código en todos los cuadros); sin verlo SALIDA_MS,
//     salió de la cámara. Los dos se miden con el reloj de la cámara (avanzarReloj), que no
//     cuenta las trabas: con el reloj de verdad, una traba de 2 s y un cuadro sin código
//     cerraban a medias la etiqueta que seguía en la mano.
//   · Una etiqueta cerrada a medias (salió o llegó otra) se sigue leyendo si su código
//     vuelve, hasta quedar completa. Antes quedaba en «Solo el código» para siempre.
//   · Etiqueta girada: el código se lee en cualquier sentido, pero el texto al revés sale
//     ilegible (6 de las 20 fotos estaban de costado o al revés). Si en varios cuadros con
//     código hay texto sin ninguna palabra de la etiqueta, se prueba el texto girado.

import { codigosEnLaFoto, type CodigoEtiqueta } from "../codigo-barras";
import { leerEtiqueta, type LecturaEtiqueta } from "./index";
import { comparable, palabra } from "./normalizar";
import { distancia, resultadoVotos, sumarCuadro, type ResultadoVotos, type Votos } from "./votos";

/** Un cuadro sin código sigue contando para la etiqueta si su código se vio hace menos de
 *  esto. */
export const CONTINUIDAD_MS = 700;
/** Sin ver el código de la etiqueta este tiempo, salió de la cámara: se cierra. */
export const SALIDA_MS = 1500;
/** Entre dos cuadros, el reloj de la cámara avanza a lo más esto. Un cuadro normal llega
 *  cada 120 a 320 ms (specs 029 y 034); una traba deja 1 a 5 s sin cuadros (spec 028). */
export const TOPE_HUECO_MS = 500;

/** `real`: cuándo llegó el último cuadro (0: recién prendida o tras una pausa); `camara`:
 *  el tiempo con cuadros llegando, que es lo que miden CONTINUIDAD_MS y SALIDA_MS. */
export type RelojCamara = { real: number; camara: number };
export const RELOJ_INICIAL: RelojCamara = { real: 0, camara: 0 };

/** El reloj con un cuadro más: el hueco desde el anterior cuenta hasta TOPE_HUECO_MS. Si la
 *  cámara se trabó, la etiqueta no estuvo fuera de ella: estuvo sin cuadros. */
export function avanzarReloj(r: RelojCamara, ahora: number): RelojCamara {
  const hueco = r.real ? Math.min(Math.max(ahora - r.real, 0), TOPE_HUECO_MS) : 0;
  return { real: ahora, camara: r.camara + hueco };
}

export type EtiquetaEnCurso = {
  codigo: CodigoEtiqueta;
  votos: Votos | null;
  /** Cuándo se vio su código por última vez (reloj de la cámara). */
  ultimoCodigo: number;
  /** Quedó completa: no se lee más. */
  leida: boolean;
  /** Se cerró con lo firme sin quedar completa: si su código vuelve, se sigue leyendo. */
  aMedias?: boolean;
};

export type Paso =
  | { tipo: "nada" }
  /** La etiqueta en curso salió de la cámara sin quedar leída: se cierra con lo firme. */
  | { tipo: "salio" }
  /** Otra etiqueta: la anterior, si no quedó leída, se cierra con lo firme. */
  | { tipo: "nueva"; codigo: CodigoEtiqueta; votos: Votos | null }
  /** Un cuadro más de la etiqueta en curso; `listo`: todo firme, se cierra completa. */
  | { tipo: "sumar"; votos: Votos | null; conCodigo: boolean; listo: boolean };

/** Más dígitos distintos que esto entre la OF impresa del texto y la del código, y el texto es de
 *  otra caja (la de al lado en el cuadro). Uno o dos son una mala lectura (0 por 8) y cuentan,
 *  como antes: botar el cuadro por cualquier dígito se probó y se quitó. Vale con el texto
 *  recortado por posición (APK 1.17.0, la caja derecha); sin posición, o en un cuadro sin código,
 *  hace falta la OF exacta (ver `pasoDelCuadro`). */
export const DIGITOS_OTRA_CAJA = 2;

/** ¿El texto del cuadro es de otra caja que la del código? Así el nombre y el teléfono de la
 *  etiqueta vecina no quedan en este pedido (dueño, 2026-12-01). Sin OF impresa, cuenta. */
export function textoDeOtraCaja(lectura: LecturaEtiqueta | null, of: string): boolean {
  const impresa = lectura?.ofImpresa;
  return impresa != null && distancia(impresa, of) > DIGITOS_OTRA_CAJA;
}

/** La caja como clave: su OF y su bulto («?» sin bulto, la OF escrita a mano). */
export function claveEtiqueta(c: { of: string; bulto: number | null }): string {
  return `${c.of}-${c.bulto ?? "?"}`;
}

/** ¿La misma caja? Misma OF y mismo bulto; la OF escrita a mano no trae bulto y vale por
 *  cualquiera. */
export function mismaEtiqueta(a: CodigoEtiqueta, b: CodigoEtiqueta): boolean {
  return a.of === b.of && (a.bulto == null || b.bulto == null || a.bulto === b.bulto);
}

/** La OF escrita a mano vale solo mientras se lee esa caja: si no, su número impreso en un
 *  cuadro sin código la reabría encima de otra (borraba sus votos y le sumaba bultos falsos). */
export function ofEscritaVigente(actual: { codigo: CodigoEtiqueta; escrita?: boolean } | null, ofAMano: string | null): string | null {
  return actual?.escrita && ofAMano != null && actual.codigo.of === ofAMano ? ofAMano : null;
}

/** Qué hacer con un cuadro. `ofAMano`: la OF escrita (código dañado); un cuadro cuyo texto
 *  la trae impresa cuenta como su código. `yaLeidas`: las cajas ya completas (claveEtiqueta),
 *  que no le quitan el turno a una nueva. `cuadro.textoDe`: el texto de la etiqueta de un código
 *  según dónde está cada renglón (posicion.ts, APK 1.17.0); sin él, el texto del cuadro entero. */
export function pasoDelCuadro(
  actual: EtiquetaEnCurso | null,
  cuadro: { codigos: string[]; texto: string; textoDe?: (codigo: CodigoEtiqueta) => string | null },
  ahora: number,
  ofAMano: string | null = null,
  yaLeidas: ReadonlySet<string> = new Set(),
): { paso: Paso; lectura: LecturaEtiqueta | null; conCodigo: boolean } {
  const enCuadro = codigosEnLaFoto(cuadro.codigos);
  const ofs = new Set(enCuadro.map((c) => c.of));
  // Con dos códigos distintos y sin saber dónde está cada renglón, el texto no se sabe de cuál es.
  const lectura = cuadro.texto.trim() && ofs.size <= 1 && deEtiqueta(cuadro.texto) ? leerEtiqueta(cuadro.texto) : null;
  const manual = ofAMano && lectura?.ofImpresa === ofAMano ? { of: ofAMano, bulto: null } : null;
  // La OF escrita a mano (sin bulto) vale por su caja, pero un código de esa OF con su bulto es
  // una caja que se cuenta (dueño, 2026-12-01: «debería contarse si es que se lee esa OF en un
  // bulto»; antes la caja hermana se tomaba por la escrita y nunca sumaba).
  const esLaActual = (c: CodigoEtiqueta) => actual != null && mismaEtiqueta(c, actual.codigo) && !(actual.codigo.bulto == null && c.bulto != null);
  const deLaActual = enCuadro.find(esLaActual);
  // La en curso ya completa no tapa a otra caja del cuadro que todavía no se lee.
  const otra = actual?.leida ? enCuadro.find((c) => !esLaActual(c) && !yaLeidas.has(claveEtiqueta(c))) : undefined;
  // Con una caja a medio leer, un cuadro con solo cajas ya leídas no le quita el turno: su código
  // falló un cuadro y la ya leída seguía a la vista, y la que se leía se cerraba a medias y volvía
  // a empezar sin votos (medido con pruebas/etiqueta-sintetica.mjs, 2026-12-01). Ese texto puede
  // ser de la ya leída: no vota.
  const soloYaLeidas = actual != null && !actual.leida && !actual.aMedias && !deLaActual && enCuadro.length > 0 && enCuadro.every((c) => yaLeidas.has(claveEtiqueta(c)));
  const codigo = soloYaLeidas ? null : (otra ?? deLaActual ?? enCuadro[0] ?? manual);
  const conCodigo = enCuadro.length > 0;
  const nada = { paso: { tipo: "nada" } as Paso, lectura, conCodigo };
  if (soloYaLeidas) return ahora - actual.ultimoCodigo > SALIDA_MS ? { paso: { tipo: "salio" }, lectura, conCodigo } : nada;
  /** Lo que el texto aporta a la caja de ese código: el de su etiqueta si se sabe dónde está, y
   *  nada si es de otra caja. */
  const textoPara = (c: CodigoEtiqueta) => {
    const suyo = cuadro.textoDe?.(c);
    const l = suyo != null ? (suyo.trim() && deEtiqueta(suyo) ? leerEtiqueta(suyo) : null) : lectura;
    // Sin la posición de cada renglón (APK anterior a la 1.17.0, o la etiqueta leída de costado)
    // el texto es el del cuadro entero, y las cajas vecinas de una misma guía tienen OF que difieren
    // en uno o dos dígitos: vota solo si trae impresa la OF exacta (dueño, 2026-12-02; medido con
    // pruebas/etiqueta-sintetica.mjs: pila revuelta con la APK 1.16, equivocados 115 → 17).
    // También cuando hay posiciones pero este código llegó sin su caja (se usa el cuadro entero).
    if (suyo == null && l && l.ofImpresa !== c.of) return null;
    return textoDeOtraCaja(l, c.of) ? null : l;
  };

  if (!codigo) {
    if (!actual || actual.leida || actual.aMedias) return nada;
    if (ahora - actual.ultimoCodigo < CONTINUIDAD_MS) {
      // Sin código en el cuadro, el texto puede ser de la caja siguiente que ya entró: vota solo con
      // la OF exacta impresa (dueño, 2026-12-02).
      return { paso: { tipo: "sumar", votos: sumarCuadro(actual.votos, actual.codigo, lectura?.ofImpresa === actual.codigo.of ? lectura : null), conCodigo: false, listo: false }, lectura, conCodigo };
    }
    return ahora - actual.ultimoCodigo > SALIDA_MS ? { paso: { tipo: "salio" }, lectura, conCodigo } : nada;
  }
  if (!actual || !esLaActual(codigo)) {
    return { paso: { tipo: "nueva", codigo, votos: sumarCuadro(null, codigo, textoPara(codigo)) }, lectura, conCodigo };
  }
  const votos = sumarCuadro(actual.votos, codigo, textoPara(codigo));
  const listo = !actual.leida && votos !== null && resultadoVotos(votos).listo;
  return { paso: { tipo: "sumar", votos, conCodigo: true, listo }, lectura, conCodigo };
}

/** Solo lo firme va al pedido: lo visto una vez o empatado queda sin leer. */
export function soloLoFirme(v: ResultadoVotos): LecturaEtiqueta {
  return sinLoDudoso(v.lectura);
}

/** Una lectura sin lo que quedó por revisar: eso no se guarda solo en el pedido (también la foto
 *  y el texto pegado; revisión 2026-12-01: un teléfono en duda llenaba el pedido igual). */
export function sinLoDudoso(l: LecturaEtiqueta): LecturaEtiqueta {
  const firme = (dudoso: string) => !l.dudosos.includes(dudoso);
  return {
    ...l,
    destinatario: firme("destinatario") ? l.destinatario : null,
    telefono: firme("telefono") ? l.telefono : null,
    direccion: firme("direccion") ? l.direccion : null,
    porPagar: firme("pago") ? l.porPagar : null,
    montoPorPagar: firme("montoPorPagar") ? l.montoPorPagar : null,
    bultosTotal: firme("bultosTotal") ? l.bultosTotal : null,
  };
}

/** ¿La foto que se sacó al cerrar es de esta etiqueta? Su código de Starken (y ningún otro)
 *  o, sin código, su OF impresa. Antes se guardaba cualquiera: si el conductor ya había
 *  pasado a otra caja, el pedido quedaba con la etiqueta de otra persona. */
export function fotoEsDe(foto: { codigos: string[]; texto: string }, of: string): boolean {
  const codigos = codigosEnLaFoto(foto.codigos);
  if (codigos.length) return codigos.every((c) => c.of === of);
  return Boolean(foto.texto.trim()) && leerEtiqueta(foto.texto).ofImpresa === of;
}

// ------------------------------------------------------------------ etiqueta girada

/** En qué orden se prueba el giro del texto: al revés es lo más común en el auto. */
export const GIROS = [0, 180, 90, 270] as const;
export type Giro = (typeof GIROS)[number];
/** Cuadros seguidos con código y texto sin ninguna palabra de la etiqueta antes de girar. */
export const CUADROS_PARA_GIRAR = 3;
/** Con menos letras, la etiqueta está lejos o movida: no dice nada del giro. */
const LETRAS_MINIMAS = 30;
/** Lo que se lee hasta de lejos en toda etiqueta derecha (la letra grande de abajo dice
 *  «R15 ARICA DOMICILIO» o «HUB ARICA»). */
const ANCLAS = palabra(
  "ARICA", "STARKEN", "RAMPA", "DESTINATARIO", "DIRECCION", "BULTO", "DOMICILIO", "HUB",
  // Revisión 2026-12-01: una etiqueta derecha sin ninguna de las de arriba se giraba.
  "TEL", "TELEFONO", "FONO", "POR PAGAR", "CONTADO", "REMITENTE", "O.F",
);

/** ¿Dice algo de una etiqueta? Sin ninguna de sus palabras el texto no vota: leído con el giro
 *  equivocado sale revuelto, y un número cualquiera (la OF dada vuelta, «955000002») pasaba por
 *  teléfono y quedaba firme en dos cuadros (medido con pruebas/etiqueta-sintetica.mjs, 2026-12-01:
 *  ~1 de cada 70 cajas tras una al revés). Todo dato de la etiqueta viene con su palabra. */
const deEtiqueta = (texto: string) => ANCLAS.test(comparable(texto));

/** `probado`: el último giro torcido que se probó, para seguir desde ahí tras volver a 0. */
export type EstadoGiro = { giro: Giro; sinAncla: number; probado?: Giro };

/** Los giros que no son derecho, en el orden en que se prueban: al revés es lo más común. */
const TORCIDOS: readonly Giro[] = [180, 90, 270];

export const GIRO_INICIAL: EstadoGiro = { giro: 0, sinAncla: 0 };

/** El texto con que se decide el giro: el de la caja que se está leyendo si se sabe dónde está
 *  (APK 1.17.0), y si no, el del cuadro entero. Con el cuadro entero, la caja vecina legible a la
 *  vista hacía creer que el giro servía y la caja girada no se leía nunca (medido con
 *  pruebas/etiqueta-sintetica.mjs, 2026-12-02). */
export function textoParaGirar(
  paso: Paso,
  actual: EtiquetaEnCurso | null,
  texto: string,
  textoDe?: (codigo: CodigoEtiqueta) => string | null,
): string {
  const codigo = paso.tipo === "nueva" ? paso.codigo : actual?.codigo;
  const suyo = codigo && textoDe ? textoDe(codigo) : null;
  return suyo ?? texto;
}

/** El giro con que se lee el texto de los cuadros siguientes. Se queda con el que sirvió
 *  (las cajas de una pila suelen venir igual) y prueba el siguiente tras
 *  CUADROS_PARA_GIRAR cuadros con código y texto ilegible. */
export function siguienteGiro(e: EstadoGiro, conCodigo: boolean, texto: string): EstadoGiro {
  if (!conCodigo) return e;
  // El giro sirvió: se queda, y la próxima vez se empieza a probar desde el principio (al revés).
  if (ANCLAS.test(comparable(texto))) return e.sinAncla || e.probado != null ? { giro: e.giro, sinAncla: 0 } : e;
  if ((texto.match(/\p{L}/gu)?.length ?? 0) < LETRAS_MINIMAS) return e;
  if (e.sinAncla + 1 < CUADROS_PARA_GIRAR) return { ...e, sinAncla: e.sinAncla + 1 };
  // Una caja derecha después de una al revés: se vuelve primero a 0, lo más común. Antes probaba
  // 90 y 270 antes de volver (~9 cuadros leídos revueltos; medido con etiqueta-sintetica.mjs,
  // 2026-12-01). Si a 0 tampoco, sigue con el torcido siguiente al último probado.
  if (e.giro !== 0) return { giro: 0, sinAncla: 0, probado: e.giro };
  const i = e.probado != null ? TORCIDOS.indexOf(e.probado) : -1;
  return { giro: TORCIDOS[(i + 1) % TORCIDOS.length], sinAncla: 0 };
}
