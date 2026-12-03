"use client";

// Campo de dirección que OFRECE direcciones mientras se escribe: así se sabe ahí
// mismo que existe, y se guardan las coordenadas de la puerta elegida en vez de
// las que adivine después el geocodificador. Elegir no es obligatorio: sin señal
// o sin token no aparecen sugerencias y se geocodifica el texto al guardar.
//
// - Cada renglón dice cuánto confiar en él: de qué proveedor salió y si es "otro
//   número" (el más peligroso: se ve normal y no es esa puerta), "sin número" o
//   "poco preciso" (ver lista-sugerencias.tsx). Ninguna marca bloquea nada.
// - El número se busca en la calle aunque el nombre venga a medias ("Linderos
//   3536" → "Avenida Linderos Poniente 3536", ver completarNumeroEnCalles).
// - Elegida, se ve en el mapa (mapa-punto.tsx), solo si hay coordenadas; el
//   espacio se puede reservar desde el principio (prop reservarMapa).

import { useEffect, useId, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/comun/utils";
import { inputClass } from "@/components/ui/input";
import { CajaCampo, entradaCampo } from "@/components/ui/campo";
import { MapaPunto, MapaPuntoVacio } from "./mapa-punto";
import { ListaSugerencias } from "./lista-sugerencias";
import type { SugerenciaDireccion } from "@/lib/geo/geocoding";
import type { Coordenada } from "@/lib/geo/coordenada";
import { MIN_CARACTERES, MS_CIERRE_TRAS_BLUR } from "./esperas";
import { useSugerencias } from "./use-sugerencias";

export function DireccionInput({
  value,
  onChange,
  onSeleccionar,
  /** Se muestra cuando el texto actual corresponde a una sugerencia elegida:
   *  es la señal de "esta dirección está confirmada en el mapa". */
  confirmada = false,
  /** Si se pasa, cuando ninguna búsqueda encuentra la dirección aparece la
   *  opción de darla por buena tal como está escrita.
   *
   *  Existe para que quedarse con el texto a mano sea una DECISIÓN y no lo que
   *  pasa por defecto cuando nadie eligió nada. La diferencia importa: un pedido
   *  que nadie confirmó tiene que llegar advertido a la ruta. */
  onConfirmarManual,
  /** Coordenadas que el PADRE ya conoce para el texto que hay escrito ahora: un
   *  pedido que se está editando, o el candidato que se eligió de la lista de
   *  dudas. El campo no puede saberlas por su cuenta —nadie eligió nada en esta
   *  pantalla— y sin esto la vista previa no aparecería al abrir un pedido
   *  guardado.
   *
   *  El padre es el responsable de pasar null cuando el texto ya no corresponde
   *  a esas coordenadas; si no, se dibujaría el punto de la dirección anterior. */
  punto,
  /** Reserva el espacio del mapa aunque todavía no haya punto (ver
   *  MapaPuntoVacio). Con esto, elegir una dirección no empuja hacia abajo lo
   *  que viene después del campo: la imagen aparece dentro de un hueco que ya
   *  estaba ahí.
   *
   *  Va por prop y no siempre porque no en todas las pantallas sobra ese espacio:
   *  en el panel de la empresa el campo vive en una rejilla de dos columnas, y en
   *  el punto de partida de la ruta, dentro de la cabecera de la hoja. */
  reservarMapa = false,
  sinCaja = false,
  id,
  name,
  placeholder = "Calle y número",
  etiqueta,
  disabled,
  className,
}: {
  value: string;
  onChange: (texto: string) => void;
  /** El elegido trae lat/lng: guardarlas evita geocodificar de nuevo y apunta
   *  la ruta a la puerta que el conductor vio en la lista. */
  onSeleccionar?: (sugerencia: SugerenciaDireccion) => void;
  confirmada?: boolean;
  onConfirmarManual?: (texto: string) => void;
  punto?: Coordenada | null;
  reservarMapa?: boolean;
  /** Sin caja ni etiqueta propias: el campo va dentro de una fila de formulario que ya las
   *  pone (app del conductor, spec 050). El panel no lo usa. */
  sinCaja?: boolean;
  id?: string;
  /** Para formularios que se envían con FormData (ver empresa-form). */
  name?: string;
  placeholder?: string;
  /** Con etiqueta, la caja de la app del conductor: la etiqueta va adentro
   *  (ver ui/campo.tsx). Sin ella, el campo de siempre del panel. */
  etiqueta?: string;
  disabled?: boolean;
  className?: string;
}) {
  // La etiqueta de la caja y la lista de sugerencias se cuelgan de este id.
  const propio = useId();
  const idCampo = id ?? propio;
  const [abierta, setAbierta] = useState(false);
  // La última sugerencia elegida en ESTA pantalla: mientras el campo diga
  // exactamente su texto, no hay nada que sugerir (ya eligió) y no se gasta una
  // consulta. Se guarda con su punto —no solo el texto— porque es lo que dibuja
  // la vista previa sin que el padre tenga que enterarse de nada.
  //
  // "punto: null" es el caso de la dirección que el conductor dio por buena a mano:
  // eligió, pero no hay coordenadas que mostrar.
  const [elegido, setElegido] = useState<{ texto: string; punto: Coordenada | null } | null>(
    null,
  );
  const textoElegido = elegido?.texto ?? null;
  const cierreRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  const consulta = value.trim();
  const buscable = consulta.length >= MIN_CARACTERES && consulta !== textoElegido;

  // Nada que buscar (campo cerrado, texto corto, o ya eligió una): la lista guardada no se
  // borra, simplemente no se muestra (use-sugerencias.ts).
  const { lista, buscando: buscandoAhora, sinResultados, resaltada, setResaltada } = useSugerencias(consulta, abierta && buscable);

  useEffect(() => () => {
    if (cierreRef.current) clearTimeout(cierreRef.current);
  }, []);

  // El formulario del conductor vive dentro de una hoja que se desplaza, así que el
  // campo puede quedar en la mitad de abajo y la lista dibujarse fuera de lo que
  // se ve — parecería que no hay sugerencias. "nearest" no mueve nada si ya está
  // a la vista.
  useEffect(() => {
    if (lista.length === 0) return;
    listaRef.current?.scrollIntoView({ block: "nearest" });
  }, [lista.length]);

  function elegir(s: SugerenciaDireccion) {
    setElegido({ texto: s.direccion, punto: { lat: s.lat, lng: s.lng } });
    onChange(s.direccion);
    onSeleccionar?.(s);
    setAbierta(false);
    // Cierra el teclado del teléfono: ya no hay nada que escribir en el campo.
    inputRef.current?.blur();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (lista.length === 0) return;

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = lista.length;
      // Empieza en -1 (nada resaltado): la primera flecha abajo lleva al primero
      // y la primera flecha arriba, al último.
      setResaltada((i) =>
        e.key === "ArrowDown" ? (i >= n - 1 ? 0 : i + 1) : i <= 0 ? n - 1 : i - 1,
      );
      return;
    }
    if (e.key === "Enter") {
      // Sin nada resaltado, Enter toma la primera: es lo que espera cualquiera
      // que escribió la dirección completa y ve su coincidencia arriba.
      const elegida = lista[resaltada] ?? lista[0];
      if (elegida) {
        e.preventDefault();
        elegir(elegida);
      }
      return;
    }
    if (e.key === "Escape") {
      setAbierta(false);
    }
  }

  const mostrarLista = abierta && (lista.length > 0 || buscandoAhora || sinResultados);

  // El punto que se dibuja debajo. Lo que se eligió ACÁ manda sobre lo que trae
  // el padre: es lo más nuevo de los dos, y su "punto: null" (la dirección dada
  // por buena a mano) tiene que poder tapar unas coordenadas viejas.
  const puntoPreview: Coordenada | null =
    elegido && elegido.texto === consulta ? elegido.punto : consulta ? punto ?? null : null;

  // La dirección que el conductor dio por buena a mano sabiendo que no se pudo
  // ubicar. No es "todavía no eligió": eligió, y lo que eligió no tiene punto.
  const sinUbicarAMano = elegido != null && elegido.texto === consulta && elegido.punto === null;

  const icono = buscandoAhora ? (
    <Loader2 className="h-4 w-4 animate-spin text-muted" />
  ) : confirmada && !sinCaja ? (
    <Check className="h-4 w-4 text-ok" />
  ) : null;

  const entrada = (
    <input
      ref={inputRef}
      id={idCampo}
      name={name}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      autoComplete="off"
      role="combobox"
      aria-expanded={mostrarLista}
      aria-autocomplete="list"
      aria-controls={`${idCampo}_sugerencias`}
      className={etiqueta || sinCaja ? cn(entradaCampo, sinCaja && icono && "pr-7") : cn(inputClass, icono && "pr-9")}
      onChange={(e) => {
        onChange(e.target.value);
        setAbierta(true);
      }}
      onFocus={() => {
        if (cierreRef.current) clearTimeout(cierreRef.current);
        setAbierta(true);
      }}
      onBlur={() => {
        cierreRef.current = setTimeout(() => setAbierta(false), MS_CIERRE_TRAS_BLUR);
      }}
      onKeyDown={onKeyDown}
    />
  );

  return (
    <div className={cn("relative", className)}>
      <div className="relative">
        {etiqueta && !sinCaja ? (
          <CajaCampo etiqueta={etiqueta} htmlFor={idCampo} fin={icono}>
            {entrada}
          </CajaCampo>
        ) : sinCaja ? (
          <>
            {entrada}
            {icono ? <span className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2">{icono}</span> : null}
          </>
        ) : (
          <>
            {entrada}
            {icono ? <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">{icono}</span> : null}
          </>
        )}

        {/* La lista cuelga del contenedor DEL CAMPO y no del componente entero:
            su "top-full" tiene que caer justo debajo del input. Colgada del de
            afuera, la vista previa que ahora se dibuja abajo la empujaba lejos
            del campo, con un hueco de mapa en el medio. */}
        {mostrarLista ? (
          <ListaSugerencias
            listaRef={listaRef}
            id={`${idCampo}_sugerencias`}
            lista={lista}
            resaltada={resaltada}
            onResaltar={setResaltada}
            onElegir={elegir}
            buscando={buscandoAhora}
            sinResultados={sinResultados}
            consulta={consulta}
            onUsarTalCual={
              onConfirmarManual
                ? () => {
                    onConfirmarManual(consulta);
                    setElegido({ texto: consulta, punto: null });
                    setAbierta(false);
                    inputRef.current?.blur();
                  }
                : null
            }
          />
        ) : null}
      </div>

      {/* Dónde quedó el punto, para no confiar en el texto (sin punto, el hueco si se pidió). En una
          fila de formulario (`sinCaja`) el mapa va en la tarjeta (spec 050, M3): aquí sería otro. */}
      {puntoPreview && !sinCaja ? (
        <MapaPunto
          lat={puntoPreview.lat}
          lng={puntoPreview.lng}
          etiqueta={consulta}
          className="mt-2"
          // Sirve para las tres pantallas que usan este campo, y en dos de
          // ellas la dirección es de donde SALE la ruta, no a donde llega: por
          // eso dice "el punto" y no "la parada".
          pie="Punto que usará la ruta. Si no corresponde, corrige la dirección."
        />
      ) : reservarMapa ? (
        <MapaPuntoVacio
          className="mt-2"
          tono={sinUbicarAMano ? "aviso" : "neutro"}
          pie={
            sinUbicarAMano
              ? "Sin ubicación en el mapa. No se incluirá en la ruta hasta corregir la dirección."
              : "Sin punto"
          }
        />
      ) : null}
    </div>
  );
}
