// Teléfono del conductor: llamar, mantener la pantalla encendida (spec 015) y leer
// el texto de una foto (spec 005). Ya no se lee el registro de llamadas: saber si
// contestó no ayuda a repartir (el dueño, 2026-11-06, spec 020).
// Dentro de la APK usa el plugin propio `Telefono`
// (android/…/TelefonoPlugin.java); fuera de ella, lo que ya hacía la web.
// Contrato: specs/015-app-android/contracts/nativo.md.
import { registerPlugin } from "@capacitor/core";
import { esApp } from "./entorno";

type EstadoPermiso = "granted" | "denied" | "prompt" | "prompt-with-rationale";

/** Permisos de la APK; `ubicacion` = ubicación precisa (el WebView no trae
 *  `navigator.permissions`). */
type PermisosApp = { llamadas: EstadoPermiso; ubicacion: EstadoPermiso };

type PluginTelefono = {
  checkPermissions(): Promise<PermisosApp>;
  llamar(opciones: { numero: string; altavoz: boolean }): Promise<void>;
  pantallaEncendida(opciones: { encendida: boolean }): Promise<void>;
  /** `girar` (APK 1.17.0): la etiqueta se prueba también girada; con ella vienen los renglones con
   *  su caja y el giro que sirvió (antes, solo el texto). */
  leerTexto(opciones: { imagen: string; girar?: boolean }): Promise<{ texto: string; renglones?: RenglonDeFoto[]; giro?: number }>;
};

const Telefono = registerPlugin<PluginTelefono>("Telefono");

/** Deja solo dígitos y el "+": lo que entiende tanto `tel:` como Android. */
function limpiar(numero: string): string {
  return numero.replace(/[^\d+]/g, "");
}

// Las llamadas en altavoz (dueño, 2026-11-14): el conductor va manejando y llama
// con un toque. Lo elige en Menú → Accesibilidad; se guarda en el teléfono, no
// es un dato del día (sobrevive al cierre). Solo vale para la llamada directa de
// la APK 1.8.1 o posterior: una anterior ignora el dato, y el marcador no lo
// recibe.
const CLAVE_SIN_ALTAVOZ = "ares-llamar-sin-altavoz";

/** ¿Las llamadas salen en altavoz? Activado mientras no se apague. */
export function altavozAlLlamar(): boolean {
  try {
    return globalThis.localStorage?.getItem(CLAVE_SIN_ALTAVOZ) !== "si";
  } catch {
    return true;
  }
}

export function elegirAltavozAlLlamar(activado: boolean): void {
  try {
    if (activado) globalThis.localStorage?.removeItem(CLAVE_SIN_ALTAVOZ);
    else globalThis.localStorage?.setItem(CLAVE_SIN_ALTAVOZ, "si");
  } catch {
    // Sin localStorage queda en altavoz.
  }
}

/** Llama al número. "directa" = la llamada ya salió desde la APK; "marcador" =
 *  se abrió el marcador (navegador, o la APK sin permiso de llamadas). */
export async function llamar(numero: string): Promise<"directa" | "marcador"> {
  const limpio = limpiar(numero);
  if (esApp()) {
    try {
      await Telefono.llamar({ numero: limpio, altavoz: altavozAlLlamar() });
      return "directa";
    } catch {
      // Sin permiso o sin soporte: se sigue con el marcador, como en la web.
    }
  }
  window.location.href = `tel:${limpio}`;
  return "marcador";
}

/** Estado de los permisos de la APK (para el diagnóstico); null fuera de ella. */
export async function permisosTelefono(): Promise<PermisosApp | null> {
  if (!esApp()) return null;
  try {
    return await Telefono.checkPermissions();
  } catch {
    return null;
  }
}

/** Dentro de la APK, mantiene la pantalla encendida mientras `encendida` sea true
 *  (no se suelta al volver de una llamada). En el navegador no hace nada: ahí lo
 *  resuelve usePantallaEncendida con Screen Wake Lock. */
export async function pantallaEncendida(encendida: boolean): Promise<void> {
  if (!esApp()) return;
  try {
    await Telefono.pantallaEncendida({ encendida });
  } catch {
    // Sin soporte: la pantalla se apaga como siempre.
  }
}

/** Un renglón de la foto con su caja, en píxeles de la foto derecha. */
/** `numeros` (APK 1.17.0): las palabras con dígitos de un renglón con 7 o más, con la confianza de cada
 *  carácter. */
export type RenglonDeFoto = { texto: string; x: number; y: number; ancho: number; alto: number; numeros?: { texto: string; confianzas: number[] }[] };

/** La etiqueta de una foto, leída en el teléfono: el texto y, desde la APK 1.17.0, cada renglón con
 *  su caja y la foto probada también girada (la etiqueta al revés o de costado). null fuera de la
 *  APK o si no se leyó nada. */
export async function etiquetaDeFoto(foto: Blob): Promise<{ texto: string; renglones: RenglonDeFoto[] | null } | null> {
  if (!esApp()) return null;
  try {
    const r = await Telefono.leerTexto({ imagen: await enBase64(foto), girar: true });
    return r.texto.trim() ? { texto: r.texto, renglones: r.renglones?.length ? r.renglones : null } : null;
  } catch {
    return null;
  }
}

/** El texto de una foto, leído en el teléfono (ML Kit): sin red y sin costo. null
 *  fuera de la APK, con una APK anterior a esta función o si no se leyó nada. */
export async function textoDeFoto(foto: Blob): Promise<string | null> {
  if (!esApp()) return null;
  try {
    const { texto } = await Telefono.leerTexto({ imagen: await enBase64(foto) });
    return texto.trim() ? texto : null;
  } catch {
    return null;
  }
}

function enBase64(foto: Blob): Promise<string> {
  return new Promise((listo, fallo) => {
    const lector = new FileReader();
    lector.onload = () => listo(String(lector.result).replace(/^data:[^,]*,/, ""));
    lector.onerror = () => fallo(lector.error);
    lector.readAsDataURL(foto);
  });
}
