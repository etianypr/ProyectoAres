// El narrador (dueño, 2026-12-02: «un narrador para tener en mente la dirección»): al cerrar una
// parada dice «{dirección} para {nombre}». No es navegación: la guía de ARES sigue sin voz
// (spec 047). En la APK 1.18.0 habla la voz de Android (android/…/NarradorPlugin.java); la
// WebView no trae la del navegador. Fuera de la APK, la del navegador, para probar.
//
// En los dos, solo voces instaladas en el equipo: una «por internet» mandaría la dirección y el
// nombre afuera (docs/PRIVACIDAD.md). Encendido, la voz y la velocidad se guardan en el teléfono
// y no son datos del día (como el altavoz, telefono.ts).
import { registerPlugin } from "@capacitor/core";
import { esApp } from "./entorno";

export type VozNarrador = { id: string; idioma: string };

type PluginNarrador = {
  voces(): Promise<{ voces: VozNarrador[] }>;
  decir(opciones: { texto: string; voz: string | null; velocidad: number }): Promise<void>;
  callar(): Promise<void>;
};

const Narrador = registerPlugin<PluginNarrador>("Narrador");

/** La que eligió el dueño en la maqueta (1 = la normal de la voz). */
export const VELOCIDAD_NARRADOR = 1.25;

const CLAVE_APAGADO = "ares-narrador-apagado";
const CLAVE_VOZ = "ares-narrador-voz";

function leer(clave: string): string | null {
  try {
    return globalThis.localStorage?.getItem(clave) ?? null;
  } catch {
    return null;
  }
}

function guardar(clave: string, valor: string | null): void {
  try {
    if (valor == null) globalThis.localStorage?.removeItem(clave);
    else globalThis.localStorage?.setItem(clave, valor);
  } catch {
    // Sin localStorage queda lo de siempre: encendido, con la primera voz.
  }
}

/** Encendido mientras no se apague en Menú → Accesibilidad. */
export function narradorEncendido(): boolean {
  return leer(CLAVE_APAGADO) !== "si";
}

export function encenderNarrador(encendido: boolean): void {
  guardar(CLAVE_APAGADO, encendido ? null : "si");
}

/** La voz elegida, o null = la primera de la lista (la latinoamericana, si está). */
export function vozDelNarrador(): string | null {
  return leer(CLAVE_VOZ);
}

export function elegirVozDelNarrador(id: string | null): void {
  guardar(CLAVE_VOZ, id);
}

// ---- Fuera de la APK: la voz del navegador, solo las del equipo ----

function hablaWeb(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

function vocesWebInstaladas(habla: SpeechSynthesis): SpeechSynthesisVoice[] {
  return habla.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith("es"));
}

/** Algunas listas llegan vacías hasta el evento `voiceschanged`: se espera hasta 1 s. */
async function esperarVocesWeb(habla: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const ya = vocesWebInstaladas(habla);
  if (ya.length > 0 || habla.getVoices().length > 0) return ya;
  await new Promise<void>((listo) => {
    const fin = () => {
      habla.removeEventListener("voiceschanged", fin);
      listo();
    };
    habla.addEventListener("voiceschanged", fin);
    setTimeout(fin, 1000);
  });
  return vocesWebInstaladas(habla);
}

/** Las voces en español instaladas, la preferida primero. null = aquí no hay narrador (una APK
 *  anterior a la 1.18.0, o un navegador sin voz). */
export async function vocesDelNarrador(): Promise<VozNarrador[] | null> {
  if (esApp()) {
    try {
      return (await Narrador.voces()).voces;
    } catch {
      return null;
    }
  }
  const habla = hablaWeb();
  if (!habla) return null;
  return (await esperarVocesWeb(habla)).map((v) => ({ id: v.name, idioma: v.lang }));
}

/** Dice el texto con la voz elegida (o `voz`). false si no pudo: sin narrador o sin voz instalada. */
export async function decirConNarrador(texto: string, voz: string | null = vozDelNarrador()): Promise<boolean> {
  if (esApp()) {
    try {
      await Narrador.decir({ texto, voz, velocidad: VELOCIDAD_NARRADOR });
      return true;
    } catch {
      return false;
    }
  }
  const habla = hablaWeb();
  if (!habla) return false;
  const voces = await esperarVocesWeb(habla);
  const elegida = voces.find((v) => v.name === voz) ?? voces[0];
  if (!elegida) return false;
  habla.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.voice = elegida;
  frase.lang = elegida.lang;
  frase.rate = VELOCIDAD_NARRADOR;
  habla.speak(frase);
  return true;
}

/** «Deshacer»: lo que estaba diciendo ya no corresponde. */
export function callarNarrador(): void {
  if (esApp()) {
    void Narrador.callar().catch(() => undefined);
    return;
  }
  hablaWeb()?.cancel();
}

/** Al cerrar una parada: habla solo si está encendido. */
export function narrar(texto: string): void {
  if (narradorEncendido()) void decirConNarrador(texto);
}
