"use client";

// El botón de abajo de «Cargar la guía», según el paso (sale de cargar-guia.tsx,
// spec 033): el de las fotos (visor-guia.tsx), leer el texto pegado, crear los pedidos y, al
// terminar, «Optimizar ruta». Siempre, aunque el día ya tenga ruta: el flujo es guía → ⚠ →
// elegir la ruta → escanear (dueño, 2026-11-26; antes, con ruta, saltaba a «Escanear paquete»
// o «Sumar N a la ruta»). Cuando hay que confirmar algo, la pregunta va en su lugar.

import { ArrowLeft, ClipboardPaste, Loader2 } from "lucide-react";
import type { FinGuia } from "./fin-guia";
import { FranjaConfirmar } from "./franja-confirmar";
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO } from "./botones";

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export type PasoGuia = "fotos" | "pegar" | "revisar";
export type PreguntaGuia = "cerrar" | "barrido" | "medias" | "deshacer";

export function PieGuia({
  fin,
  paso,
  pregunta,
  leyendo,
  hayTexto,
  enTexto = 0,
  lineas,
  malas,
  porConfirmar,
  fotos,
  aMedias,
  pieFotos,
  onLeer,
  onVolver,
  onLeerFotos,
  onCrear,
  armar,
  onDescartar,
  onDeshacer,
  onDescartarBarrido,
  onTerminarBarrido,
  onSeguir,
  pendientes = 0,
  onDejar,
  onCancelarLectura,
}: {
  fin: FinGuia | null;
  paso: PasoGuia;
  pregunta: PreguntaGuia | null;
  leyendo: boolean;
  hayTexto: boolean;
  /** Los pedidos que trae el texto pegado. */
  enTexto?: number;
  lineas: number;
  malas: number;
  porConfirmar: number;
  fotos: number;
  /** Encargos a medias del barrido en curso (la pregunta al terminar). */
  aMedias: number;
  /** El pie del paso 1 (PieFotos). */
  pieFotos: React.ReactNode;
  onLeer: () => void;
  /** «Volver» del texto pegado a las fotos (dueño, 2026-12-03: «no se puede volver, agrega un
   *  botón»). Solo donde hay fotos (la APK, o con IA). */
  onVolver?: () => void;
  /** Hay fotos sin leer: «Leer n fotos» antes de crear. */
  onLeerFotos: () => void;
  onCrear: () => void;
  armar: () => React.ReactNode;
  /** Cerrar perdiendo lo leído. */
  onDescartar: () => void;
  /** Borrar los pedidos de la carga. */
  onDeshacer: () => void;
  /** «¿Descartar lo escaneado?»: sí. */
  onDescartarBarrido: () => void;
  /** «N a medias»: terminar igual. */
  onTerminarBarrido: () => void;
  onSeguir: () => void;
  /** ⚠ de lugar sin resolver en «Listo»: no se sigue hasta resolverlos (spec 050). */
  pendientes?: number;
  /** «Detener ubicación»: lo que falta queda sin ubicar. */
  onDejar?: () => void;
  /** «Cancelar lectura» de las fotos (spec 050). */
  onCancelarLectura?: () => void;
}) {
  if (pregunta === "cerrar") {
    const texto =
      !fin && lineas > 0
        ? `¿Descartar ${plural(lineas, "línea leída", "líneas leídas")}?`
        : fotos > 0
          ? `¿Descartar ${plural(fotos, "foto", "fotos")}?`
          : "¿Descartar el texto pegado?";
    const detalle = !fin && lineas > 0 ? "Si sales, se pierden." : fotos > 0 ? "No se han leído todavía. Si sales, se pierden." : undefined;
    return <FranjaConfirmar texto={texto} detalle={detalle} si="Descartar" onSi={onDescartar} onNo={onSeguir} />;
  }
  // Las dos preguntas del barrido de la nómina, que ahora va en esta misma ventana.
  if (pregunta === "barrido") {
    return <FranjaConfirmar texto="¿Descartar lo escaneado?" si="Descartar" onSi={onDescartarBarrido} onNo={onSeguir} />;
  }
  if (pregunta === "medias") {
    return (
      <FranjaConfirmar
        texto={`${aMedias} sin completar: se agregan sin dirección para completarlas`}
        si="Terminar ahora"
        no="Seguir escaneando"
        onSi={onTerminarBarrido}
        onNo={onSeguir}
      />
    );
  }
  // Desde la ✕ con direcciones por resolver (dueño, 2026-12-02): salir es deshacer la carga.
  if (pregunta === "deshacer" && fin?.tipo === "listo") {
    const n = fin.ids.length;
    const texto = n === 1 ? "¿Borrar el pedido de esta carga?" : `¿Borrar los ${n} pedidos de esta carga?`;
    // Sin número: los pendientes son de todo el día, y los de otra carga no se borran.
    const detalle = pendientes > 0 ? "Hay direcciones por resolver. Si sales, se borra esta carga." : undefined;
    return <FranjaConfirmar texto={texto} detalle={detalle} si="Borrar" onSi={onDeshacer} onNo={onSeguir} />;
  }

  if (fin?.tipo === "listo") {
    if (pendientes > 0) {
      return (
        <button type="button" disabled className={BOTON_PRINCIPAL}>
          Resuelve {plural(pendientes, "dirección", "direcciones")} para seguir
        </button>
      );
    }
    return <>{armar()}</>;
  }
  if (fin) {
    return (
      <button type="button" onClick={onDejar} className={BOTON_SECUNDARIO}>
        Detener ubicación
      </button>
    );
  }

  // Paso 1: Galería · disparar · «Leer n» (visor-guia.tsx).
  // «Leyendo la guía» (V2G4): solo «Cancelar lectura»; las fotos quedan.
  if (paso === "fotos" && leyendo) {
    return (
      <button type="button" onClick={onCancelarLectura} className={BOTON_SECUNDARIO}>
        Cancelar lectura
      </button>
    );
  }
  if (paso === "fotos") return <>{pieFotos}</>;
  if (paso === "pegar") {
    return (
      <div className="flex flex-col gap-2">
        <button type="button" disabled={!hayTexto || leyendo} onClick={onLeer} className={BOTON_PRINCIPAL}>
          <ClipboardPaste className="h-5 w-5" />
          {enTexto > 0 ? `Leer ${plural(enTexto, "pedido", "pedidos")}` : "Leer guía"}
        </button>
        {onVolver ? (
          <button type="button" disabled={leyendo} onClick={onVolver} className={BOTON_SECUNDARIO}>
            <ArrowLeft className="h-5 w-5" />
            Volver
          </button>
        ) : null}
      </div>
    );
  }
  if (fotos > 0) {
    return (
      <button type="button" disabled={leyendo} onClick={onLeerFotos} className={BOTON_PRINCIPAL}>
        {leyendo ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Leer {plural(fotos, "foto", "fotos")}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={lineas === 0 || malas > 0 || porConfirmar > 0 || leyendo}
      onClick={onCrear}
      className={BOTON_PRINCIPAL}
    >
      {lineas === 0
          ? "Sin pedidos leídos"
          : malas > 0 || porConfirmar > 0
            ? // Las con ⚠ también cuentan (nota del dueño en el diseño, V2G8).
              `Confirma ${plural(malas + porConfirmar, "lectura", "lecturas")} para seguir`
            : `Crear ${plural(lineas, "pedido", "pedidos")}`}
    </button>
  );
}
