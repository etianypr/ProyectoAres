"use client";

// Las direcciones que se ofrecen mientras se escribe (sale de direccion-input.tsx para que
// también las use el buscador del conductor, dueño 2026-12-01: si lo buscado no está entre los
// pedidos del día, se elige la dirección y se agrega). Tres etapas, cada una con su espera:
//   1. Google (y el Plus Code, sin red), a los 600 ms;
//   2. OpenStreetMap, aparte y después: se agrega debajo;
//   3. el número que quedó colgando de un nombre de calle a medias («Linderos 3536» →
//      «Avenida Linderos Poniente 3536», ver completarNumeroEnCalles).
// Google solo se consulta cuando el texto termina en un número (google.ts), como siempre.

import { useEffect, useState } from "react";
import {
  aplicarPuertas,
  combinarSugerencias,
  completarNumeroEnCalles,
  sugerirDirecciones,
  sugerirEnOsm,
  type PuertasEnCalles,
  type SugerenciaDireccion,
} from "@/lib/geo/geocoding";
import { MS_ESPERA_NUMERO, MS_ESPERA_OSM, MS_ESPERA_TECLEO } from "./esperas";

/** `activa`: hay algo que buscar ahora (el campo abierto, el texto largo y distinto del ya
 *  elegido). Apagada, la lista guardada no se borra: simplemente no se muestra. */
export function useSugerencias(consulta: string, activa: boolean) {
  // También con SU texto (revisión 2026-12-02): las de la dirección anterior quedaban a la vista
  // —y Enter elegía la primera— hasta que respondía Google con la nueva (hasta 12 s sin conexión):
  // era el «sale la anterior hasta poner una válida» del dueño.
  const [sugerencias, setSugerencias] = useState<{ para: string; items: SugerenciaDireccion[] }>({ para: "", items: [] });
  // Las de OpenStreetMap llegan medio segundo después que las de Google, así que
  // se guardan junto AL TEXTO que las pidió: mientras el conductor sigue
  // escribiendo, las de la palabra anterior no se muestran debajo de las nuevas.
  const [extras, setExtras] = useState<{ para: string; items: SugerenciaDireccion[] }>({ para: "", items: [] });
  // Lo que salió de buscar el número escrito en las calles que se llaman como lo
  // escrito. Guardado con SU texto, igual que las de OSM: llega el último de los tres
  // y no puede aparecer debajo de una dirección que ya no es la que se está escribiendo.
  const [puertas, setPuertas] = useState<{ para: string; res: PuertasEnCalles }>({
    para: "",
    res: { puertas: [], sinEseNumero: [] },
  });
  const [buscando, setBuscando] = useState(false);
  // Texto de la última consulta que YA respondió. Sin esto, "no encontramos esa
  // dirección" aparecía en el medio segundo entre la tecla y la consulta, cuando
  // todavía no se había buscado nada.
  const [consultado, setConsultado] = useState<string | null>(null);
  const [resaltada, setResaltada] = useState(-1);

  const deOsm = extras.para === consulta ? extras.items : [];
  const base = combinarSugerencias(sugerencias.para === consulta ? sugerencias.items : [], deOsm);
  const dePuertas = puertas.para === consulta ? puertas.res : null;
  // Las puertas encontradas van arriba y, si alguna apareció, las calles que no
  // tienen ese número salen de la lista (ver aplicarPuertas).
  const lista = activa ? (dePuertas ? aplicarPuertas(base, dePuertas) : base) : [];

  useEffect(() => {
    if (!activa) return;
    const control = new AbortController();
    const espera = setTimeout(() => {
      setBuscando(true);
      void sugerirDirecciones(consulta, control.signal).then((res) => {
        // La consulta quedó vieja: el conductor siguió escribiendo y ya hay otra en
        // camino. Pisar la lista con esta respuesta la haría parpadear.
        if (control.signal.aborted) return;
        setSugerencias({ para: consulta, items: res });
        setConsultado(consulta);
        setResaltada(-1);
        setBuscando(false);
      });
    }, MS_ESPERA_TECLEO);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [consulta, activa]);

  // OpenStreetMap en su propio efecto, para que la lista principal aparezca sin esperar
  // al proveedor más lento.
  useEffect(() => {
    if (!activa) return;
    const control = new AbortController();
    const espera = setTimeout(() => {
      void sugerirEnOsm(consulta, control.signal).then((res) => {
        if (control.signal.aborted) return;
        setExtras({ para: consulta, items: res });
      });
    }, MS_ESPERA_OSM);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [consulta, activa]);

  // Depende de lo que trajeron las otras dos: el nombre oficial de la calle lo suele tener
  // OpenStreetMap y el número de casa solo lo tiene Google (ver la cabecera de
  // lib/geo/geocoding). La lista se rearma DENTRO del efecto: la de arriba es un array
  // nuevo en cada dibujado, y como dependencia haría que esto se dispare para siempre.
  useEffect(() => {
    if (!activa) return;
    const candidatos = combinarSugerencias(sugerencias.para === consulta ? sugerencias.items : [], extras.para === consulta ? extras.items : []);
    if (candidatos.length === 0) return;
    const control = new AbortController();
    const espera = setTimeout(() => {
      void completarNumeroEnCalles(consulta, candidatos, control.signal).then((res) => {
        if (control.signal.aborted) return;
        // Sin nada que agregar ni nada que sacar, no se toca el estado: un
        // setState acá volvería a disparar este mismo efecto.
        if (res.puertas.length === 0 && res.sinEseNumero.length === 0) return;
        setPuertas({ para: consulta, res });
        setResaltada(-1);
      });
    }, MS_ESPERA_NUMERO);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [consulta, activa, sugerencias, extras]);

  // El spinner se deriva: si la consulta se canceló a mitad de camino (se eligió una, o se
  // salió del campo), "buscando" se queda en true y no hay respuesta que lo baje.
  const buscandoAhora = buscando && activa;
  return {
    lista,
    buscando: buscandoAhora,
    sinResultados: activa && !buscandoAhora && consultado === consulta && lista.length === 0,
    resaltada,
    setResaltada,
  };
}
