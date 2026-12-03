// El motor de los sonidos de ARES: notas de marimba armadas con Web Audio en el teléfono, sin
// archivos, sin licencias, sin red, y suenan al instante. Van por el volumen multimedia. Si el
// navegador no tiene audio, no suena nada. Lo usan el escáner en vivo (sonidos-escaner.ts, spec
// 028) y el cierre de una parada (sonidos-parada.ts; dueño, 2026-12-02).

/** Notas en Hz (la4 = 440). */
export const NOTAS = { do5: 523.25, re5: 587.33, mi5: 659.25, sol5: 783.99, do6: 1046.5, mi6: 1318.51, sol6: 1567.98, do7: 2093 } as const;

let contexto: AudioContext | null = null;
let salida: GainNode | null = null;

export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Contexto = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Contexto) return null;
  if (!contexto) {
    contexto = new Contexto();
    const compresor = contexto.createDynamicsCompressor();
    compresor.threshold.value = -14;
    compresor.ratio.value = 4;
    salida = contexto.createGain();
    salida.gain.value = 0.7;
    salida.connect(compresor).connect(contexto.destination);
  }
  if (contexto.state === "suspended") void contexto.resume();
  return contexto;
}

/** Un golpe: ataque corto y caída exponencial. */
function golpe(c: AudioContext, t: number, frecuencia: number, volumen: number, caida: number) {
  const oscilador = c.createOscillator();
  const ganancia = c.createGain();
  oscilador.type = "sine";
  oscilador.frequency.value = frecuencia;
  ganancia.gain.setValueAtTime(0.0001, t);
  ganancia.gain.exponentialRampToValueAtTime(volumen, t + 0.004);
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + 0.004 + caida);
  oscilador.connect(ganancia).connect(salida!);
  oscilador.start(t);
  oscilador.stop(t + caida + 0.06);
}

/** Una nota de marimba: la fundamental y su 4.º armónico (la madera). */
export function nota(c: AudioContext, t: number, frecuencia: number, largo = 0.2, volumen = 0.32) {
  golpe(c, t, frecuencia, volumen, largo);
  golpe(c, t, frecuencia * 3.93, volumen * 0.22, largo * 0.35);
}
