// Lo que dice el narrador al cerrar una parada (dueño, 2026-12-02: «el narrador debe decir
// {dirección} para {nombre}»): «Avenida Santa María 2350 para Camila Rojas.» Puro
// (pruebas/narrador.test.mjs).
//
// La guía trae las direcciones en mayúsculas y abreviadas: en mayúsculas una voz deletrea las
// palabras cortas («AV» → «a, uve») y las abreviaturas no se entienden al oído. Se dicen enteras y
// en minúsculas, sin «Arica» al final (todo el reparto es en Arica). Un Plus Code no se lee: no
// le dice nada al conductor.

const PLUS_CODE = /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{0,3}(\s|,|$)/i;

const ABREVIATURAS: readonly [RegExp, string][] = [
  [/\bavda\b\.?/gi, "avenida"],
  [/\bav\b\.?/gi, "avenida"],
  [/\bp(?:s)?je\b\.?/gi, "pasaje"],
  [/\bpobl?\b\.?/gi, "población"],
  [/\bd(?:e)?pto\b\.?/gi, "departamento"],
  [/\bgral\b\.?/gi, "general"],
  [/\bcdte\b\.?/gi, "comandante"],
  [/\bsta\b\.?/gi, "santa"],
  [/\bsto\b\.?/gi, "santo"],
  [/\bs\/n\b/gi, "sin número"],
  [/\bn[°º]\s*/gi, "número "],
  [/#\s*/g, "número "],
];

/** Las que van en minúscula dentro del nombre de una calle o de una persona. */
const MENORES = new Set(["de", "del", "la", "las", "los", "el", "y", "con"]);

/** «18 DE SEPTIEMBRE» → «18 de Septiembre». */
function comoSeDice(texto: string): string {
  return texto
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((p, i) => (i > 0 && MENORES.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

export function direccionParaDecir(direccion: string): string | null {
  const limpia = direccion.trim();
  if (!limpia || PLUS_CODE.test(limpia)) return null;
  let d = limpia
    .replace(/,\s*arica(\s*,\s*chile)?\s*$/i, "")
    .replace(/(\d)\s+arica$/i, "$1");
  for (const [abreviatura, entera] of ABREVIATURAS) d = d.replace(abreviatura, entera);
  return comoSeDice(d.replace(/\s*,\s*/g, ", "));
}

/** null = no hay nada que decir (un Plus Code sin nombre). */
export function fraseNarrador(pedido: { direccion: string; nombre: string }): string | null {
  const direccion = direccionParaDecir(pedido.direccion);
  const nombre = /\p{L}/u.test(pedido.nombre) ? comoSeDice(pedido.nombre.trim()) : null;
  if (direccion && nombre) return `${direccion} para ${nombre}.`;
  if (direccion) return `${direccion}.`;
  return nombre ? `Para ${nombre}.` : null;
}
