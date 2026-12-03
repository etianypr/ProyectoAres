"use client";

// Base local del módulo de encomiendas. Los pedidos (con nombre, teléfono y
// dirección del destinatario), la ruta del día y la cola de actividad
// pendiente de enviar viven en el TELÉFONO del conductor, no en el servidor, y
// los del destinatario se borran al cerrar el día (spec 007, docs/PRIVACIDAD.md).
//
// IndexedDB y no localStorage: localStorage es sincrónico (traba la pantalla
// mientras el conductor maneja), guarda solo texto y tiene ~5 MB. Acá se guardan
// objetos con el trazado de la ruta, que en un día de 30 paradas son
// miles de coordenadas.
//
// IMPORTANTE — la app TIENE que estar instalada ("Agregar a pantalla de
// inicio"). En iOS, un sitio abierto suelto desde el navegador pierde todo lo
// guardado después de 7 días sin usarse; una PWA instalada está exenta. Con
// los pedidos pendientes viviendo acá, instalarla dejó de ser una
// recomendación y pasó a ser requisito.
//
// Este módulo no se puede importar desde un componente de servidor:
// IndexedDB no existe ahí. De ahí el "use client".

import { hoyChile } from "@/lib/comun/fechas";
import { migrarV2, type AvisoV2, type PedidoV2, type RutaV2 } from "./almacen/migrar";
import type { ActividadPorEnviar, BorradorGuia, CalleAprendida, Foto, Pedido, PropuestaGuardada, ResumenDia, Ruta } from "./almacen/tipos";

const NOMBRE_BASE = "dashund-encomiendas";
/** El nombre que tuvo hasta 2026-10-30, cuando la empresa pasó a llamarse Dashund.
 *  Se borra al crear la nueva: si no, en un navegador quedaba huérfana con los
 *  pedidos de ese día y el cierre del día ya no la alcanzaba. Se puede quitar
 *  desde 2027. */
const NOMBRE_ANTERIOR = "pucarani-encomiendas";

// Subir la versión al agregar o quitar un store o un índice, o al mover datos
// entre stores. Un campo nuevo dentro de un objeto no la necesita —IndexedDB no
// valida campos—: se completa al leer (ver almacen/migrar.ts).
//
// v2: store "whatsapp" (coordinación del aviso de disponibilidad).
// v3: la parada y el aviso se funden en el pedido (specs 009 y 011): migrarV2
//     mueve llamada, entrega y fecha de rutas.paradas, y el aviso del store
//     "whatsapp", a cada pedido. Se borran el store "whatsapp" y el índice por
//     estado, que ya no existen.
// v4: store "dias" (spec 007): el resumen que sobrevive al borrado del día.
// v5: store "fotos" (spec 003), con índice por fecha para borrarlas con el día.
// v6: store "propuestas": la ruta propuesta y sin aceptar, para que cerrar la app no
//     obligue a armarla otra vez (dueño, 2026-11-09).
// v7: store "borradoresGuia": «Cargar la guía» leída y sin crear los pedidos, para
//     que cerrar la app no obligue a leer (y pagar) las fotos otra vez (dueño, 2026-11-13).
// v8: store "callesAprendidas" (spec 044): calle escrita → oficial, sin datos de nadie; no se
//     borra con el día ni al cerrar sesión (dueño, 2026-11-20).
const VERSION = 8;

export const STORES = {
  /** Pedidos cargados por el conductor. Clave: id (UUIDv7 del teléfono). Los ya
   *  entregados se conservan como historial local del propio conductor. */
  pedidos: "pedidos",
  /** Una fila por día trabajado. Clave: fecha "YYYY-MM-DD" en hora de Chile. */
  rutas: "rutas",
  /** Eventos de actividad esperando salir al servidor. Clave: id (UUIDv7) — el
   *  MISMO id que va a encomienda_actividad, que es lo que hace que reenviar
   *  no duplique el conteo. */
  cola: "cola",
  /** Un ResumenDia por día ya borrado (spec 007). Clave: fecha. Solo cifras. */
  dias: "dias",
  /** Foto de cada paquete (spec 003). Clave: id; índice por fecha. */
  fotos: "fotos",
  /** La propuesta de ruta a la vista y sin aceptar (generar-ruta/propuesta-guardada.ts).
   *  Clave: fecha. Una por día; se borra al usarla o descartarla. */
  propuestas: "propuestas",
  /** «Cargar la guía» a medio hacer (almacen/borrador-guia.ts). Clave: fecha. Uno
   *  por día; se borra al crear los pedidos o al descartar lo leído. */
  borradoresGuia: "borradoresGuia",
  /** Calles aprendidas (almacen/calles-aprendidas.ts, spec 044). Clave: la calle escrita. Sin
   *  número de casa ni nada de una persona: NO va en STORES_DEL_DIA. */
  callesAprendidas: "callesAprendidas",
} as const satisfies { [S in Store]: S };

/** Índice de `fotos` por día: las claves de un día sin cargar las imágenes. */
const INDICE_FOTOS_POR_FECHA = "por_fecha";

/** Los stores con datos de destinatarios: el cierre del día los vacía para esa
 *  fecha y el cierre de sesión, entero (spec 007). Todo store con datos de
 *  personas se suma acá (003: fotos; propuestas: puntos y avisos de la ruta;
 *  borradoresGuia: OF y direcciones leídas de la guía). */
export const STORES_DEL_DIA = [STORES.pedidos, STORES.rutas, STORES.fotos, STORES.propuestas, STORES.borradoresGuia] as const;

/** Qué forma guarda cada store. Leer y escribir quedan tipados por store. */
type FilaDe = {
  pedidos: Pedido;
  rutas: Ruta;
  cola: ActividadPorEnviar;
  dias: ResumenDia;
  fotos: Foto;
  propuestas: PropuestaGuardada;
  borradoresGuia: BorradorGuia;
  callesAprendidas: CalleAprendida;
};

type Store = keyof FilaDe;

/** Índice de la v1–v2 sobre `estado`, campo que ya no existe. La v3 lo borra. */
const INDICE_VIEJO_POR_ESTADO = "por_estado";

/** Store de la v2 con el aviso de cada pedido. La v3 lo funde en el pedido. */
const STORE_VIEJO_WHATSAPP = "whatsapp";

class ErrorAlmacenLocal extends Error {}

const SIN_SOPORTE =
  "Este navegador no puede guardar la ruta en el dispositivo. Abre la app instalada desde la pantalla de inicio (y no en una ventana privada).";

let basePromesa: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (basePromesa) return basePromesa;

  const promesa = new Promise<IDBDatabase>((resolve, reject) => {
    // En navegación privada de iOS y en algunos WebView, indexedDB existe pero
    // open() falla; y en otros no existe del todo. Los dos casos terminan acá
    // con un mensaje que el conductor puede accionar.
    if (typeof indexedDB === "undefined") {
      reject(new ErrorAlmacenLocal(SIN_SOPORTE));
      return;
    }

    let solicitud: IDBOpenDBRequest;
    try {
      solicitud = indexedDB.open(NOMBRE_BASE, VERSION);
    } catch {
      reject(new ErrorAlmacenLocal(SIN_SOPORTE));
      return;
    }

    solicitud.onupgradeneeded = (evento) => {
      const base = solicitud.result;
      if (!base.objectStoreNames.contains(STORES.pedidos)) {
        base.createObjectStore(STORES.pedidos, { keyPath: "id" });
      }
      if (!base.objectStoreNames.contains(STORES.rutas)) {
        base.createObjectStore(STORES.rutas, { keyPath: "fecha" });
      }
      if (!base.objectStoreNames.contains(STORES.cola)) {
        base.createObjectStore(STORES.cola, { keyPath: "id" });
      }
      if (!base.objectStoreNames.contains(STORES.dias)) {
        base.createObjectStore(STORES.dias, { keyPath: "fecha" });
      }
      if (!base.objectStoreNames.contains(STORES.fotos)) {
        base
          .createObjectStore(STORES.fotos, { keyPath: "id" })
          .createIndex(INDICE_FOTOS_POR_FECHA, "fecha");
      }
      if (!base.objectStoreNames.contains(STORES.propuestas)) {
        base.createObjectStore(STORES.propuestas, { keyPath: "fecha" });
      }
      if (!base.objectStoreNames.contains(STORES.borradoresGuia)) {
        base.createObjectStore(STORES.borradoresGuia, { keyPath: "fecha" });
      }
      if (!base.objectStoreNames.contains(STORES.callesAprendidas)) {
        base.createObjectStore(STORES.callesAprendidas, { keyPath: "escrita" });
      }

      // La transacción de versión es atómica: si la migración falla, la base
      // queda en la versión anterior con todo como estaba.
      const tx = solicitud.transaction;
      if (tx && evento.oldVersion > 0 && evento.oldVersion < 3) migrarAV3(tx);
      if (evento.oldVersion === 0) {
        try {
          indexedDB.deleteDatabase(NOMBRE_ANTERIOR);
        } catch {
          // Sin poder borrarla no hay nada más que hacer: no tapa abrir la nueva.
        }
      }
    };

    solicitud.onsuccess = () => {
      const base = solicitud.result;
      // Si otra pestaña abre una versión más nueva, esta conexión la bloquearía
      // para siempre. Se cierra sola y la próxima operación vuelve a abrir.
      base.onversionchange = () => {
        base.close();
        basePromesa = null;
      };
      // El navegador puede cerrarla solo (Android sin memoria, el almacenamiento borrado): sin
      // esto quedaba guardada una conexión muerta y toda operación fallaba hasta recargar (el
      // escáner tomaba cada etiqueta por «no está en los pedidos de hoy»). La próxima reabre.
      base.onclose = () => {
        if (basePromesa === promesa) basePromesa = null;
      };
      resolve(base);
    };

    solicitud.onerror = () =>
      reject(new ErrorAlmacenLocal(solicitud.error?.message ?? SIN_SOPORTE));

    // Otra pestaña tiene abierta una versión anterior y no la suelta.
    solicitud.onblocked = () =>
      reject(
        new ErrorAlmacenLocal(
          "La app quedó abierta en otra pestaña con una versión anterior. Ciérrala y vuelve a entrar.",
        ),
      );
  });

  basePromesa = promesa;
  // Un fallo no se cachea para siempre: si fue transitorio, el próximo intento
  // vuelve a abrir en vez de arrastrar el error toda la sesión. El catch
  // también evita que la rechazada quede sin manejar.
  promesa.catch(() => {
    if (basePromesa === promesa) basePromesa = null;
  });
  return promesa;
}

/** v2 → v3 dentro de la transacción de versión (ver almacen/migrar.ts). */
function migrarAV3(tx: IDBTransaction): void {
  const pedidos = tx.objectStore(STORES.pedidos);
  const rutas = tx.objectStore(STORES.rutas);
  if (pedidos.indexNames.contains(INDICE_VIEJO_POR_ESTADO)) {
    pedidos.deleteIndex(INDICE_VIEJO_POR_ESTADO);
  }

  const conAvisos = tx.objectStoreNames.contains(STORE_VIEJO_WHATSAPP);
  const pidePedidos = pedidos.getAll();
  const pideRutas = rutas.getAll();
  const pideAvisos = conAvisos ? tx.objectStore(STORE_VIEJO_WHATSAPP).getAll() : null;
  // Las solicitudes de una transacción se resuelven en orden: cuando llega la
  // última, las anteriores ya están.
  const ultima = pideAvisos ?? pideRutas;
  ultima.onsuccess = () => {
    const migrado = migrarV2(
      pidePedidos.result as PedidoV2[],
      pideRutas.result as RutaV2[],
      (pideAvisos?.result ?? []) as AvisoV2[],
      hoyChile(),
    );
    for (const p of migrado.pedidos) pedidos.put(p);
    for (const r of migrado.rutas) rutas.put(r);
    if (conAvisos) tx.db.deleteObjectStore(STORE_VIEJO_WHATSAPP);
  };
}

function pedir<T>(solicitud: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () =>
      reject(new ErrorAlmacenLocal(solicitud.error?.message ?? "Falló la lectura local."));
  });
}

export async function leerTodos<S extends Store>(store: S): Promise<FilaDe[S][]> {
  const base = await abrir();
  const tx = base.transaction(store, "readonly");
  return pedir(tx.objectStore(store).getAll() as IDBRequest<FilaDe[S][]>);
}

export async function leerUno<S extends Store>(store: S, clave: string): Promise<FilaDe[S] | null> {
  const base = await abrir();
  const tx = base.transaction(store, "readonly");
  const valor = await pedir(tx.objectStore(store).get(clave) as IDBRequest<FilaDe[S] | undefined>);
  return valor ?? null;
}

/** Las claves de `fotos` de un día, sin cargar las imágenes. */
export async function clavesFotosDe(fecha: string): Promise<string[]> {
  const base = await abrir();
  const tx = base.transaction(STORES.fotos, "readonly");
  const indice = tx.objectStore(STORES.fotos).index(INDICE_FOTOS_POR_FECHA);
  return pedir(indice.getAllKeys(IDBKeyRange.only(fecha))) as Promise<string[]>;
}

/** Los días que tienen alguna foto, sin cargar las imágenes: una foto suelta (su
 *  pedido ya no está) también se borra con su día (spec 033, G5). */
export async function fechasDeFotos(): Promise<string[]> {
  const base = await abrir();
  const tx = base.transaction(STORES.fotos, "readonly");
  const indice = tx.objectStore(STORES.fotos).index(INDICE_FOTOS_POR_FECHA);
  return new Promise((resolve, reject) => {
    const fechas: string[] = [];
    const cursor = indice.openKeyCursor(null, "nextunique");
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return resolve(fechas);
      fechas.push(String(c.key));
      c.continue();
    };
    cursor.onerror = () => reject(new ErrorAlmacenLocal(cursor.error?.message ?? "Falló la lectura local."));
  });
}

type Escritor = {
  guardar: <S extends Store>(store: S, valor: FilaDe[S]) => void;
  borrar: (store: Store, clave: string) => void;
  /** Vacía el store entero (cierre de sesión, spec 007). */
  vaciar: (store: Store) => void;
  /** Lee una fila y la reescribe DENTRO de la transacción; si ya no está, no
   *  hace nada (nunca revive una fila que otro borró). */
  actualizar: <S extends Store>(store: S, clave: string, cambio: (fila: FilaDe[S]) => FilaDe[S]) => void;
  /** Lee una fila y la borra DENTRO de la transacción solo si cumple `si`: la
   *  cola tacha un alta sin tachar la corrección que la reemplazó (spec 033, G5). */
  borrarSi: <S extends Store>(store: S, clave: string, si: (fila: FilaDe[S]) => boolean) => void;
};

// Escribe en uno o varios stores dentro de UNA transacción: o queda todo, o no
// queda nada. Es lo que hace que marcar una entrega no pueda dejar el pedido
// cerrado sin su evento en la cola (perdería plata del conductor) ni el evento sin
// el pedido cerrado (lo mostraría dos veces).
//
// El callback es SINCRÓNICO a propósito y no puede usar await: una transacción
// de IndexedDB se cierra sola en cuanto la cola de microtareas se vacía sin
// operaciones pendientes, así que un await en el medio la haría fallar con
// TransactionInactiveError de forma intermitente y dificilísima de reproducir.
// Recibiendo solo `guardar`/`borrar` no hay manera de escribir ese bug.
export async function escribir(
  stores: Store[],
  trabajo: (op: Escritor) => void,
): Promise<void> {
  const base = await abrir();
  return new Promise((resolve, reject) => {
    const tx = base.transaction(stores, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(new ErrorAlmacenLocal(tx.error?.message ?? "Falló el guardado local."));
    tx.onabort = () =>
      reject(new ErrorAlmacenLocal(tx.error?.message ?? "El guardado local se canceló."));

    try {
      trabajo({
        guardar: (store, valor) => void tx.objectStore(store).put(valor),
        borrar: (store, clave) => void tx.objectStore(store).delete(clave),
        vaciar: (store) => void tx.objectStore(store).clear(),
        actualizar: (store, clave, cambio) => {
          const deposito = tx.objectStore(store);
          const lectura = deposito.get(clave);
          lectura.onsuccess = () => {
            if (lectura.result) deposito.put(cambio(lectura.result));
          };
        },
        borrarSi: (store, clave, si) => {
          const deposito = tx.objectStore(store);
          const lectura = deposito.get(clave);
          lectura.onsuccess = () => {
            if (lectura.result && si(lectura.result)) deposito.delete(clave);
          };
        },
      });
    } catch (e) {
      tx.abort();
      reject(e);
    }
  });
}
