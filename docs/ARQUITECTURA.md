# Arquitectura

Fuente canónica de límites, datos, acceso y carpetas (constitución VI). Tipos y
módulos en detalle: `docs/CLASES.md`; producto y reglas: `AGENTS.md`. Estado: código al 2026-10-24 (specs 008 a 013; APK de la 015 en curso).

## 1. Sistema

```mermaid
flowchart LR
  subgraph TEL["Teléfono · APK Android o navegador · /conductor"]
    UI["pantalla.tsx + hooks"] --> LOCAL["lib/encomiendas/local"] --> IDB[("IndexedDB<br/>pedidos · rutas · cola · dias · fotos · propuestas")]
    UI --> NAT["lib/nativo"] --> PLUG["android/ · plugin Telefono<br/>llamar · pantalla<br/>texto de fotos (ML Kit)<br/>plugin Burbuja: la parada sobre Google Maps (spec 020)<br/>plugin EscanerVivo: cámara debajo de la WebView + ML Kit por cuadro (spec 028; LectorCuadros, uno o dos a la vez)<br/>y recuadros por encargo y flechas a lo que falta al barrer la nómina (MarcasEscaner, spec 036)"]
    PLUG -- "intent: el punto y su punto de paso" --> GMAPS["app Google Maps (guía)"]
    SW["sw.js · caché de /conductor"]
  end
  subgraph EXT["Proveedores"]
    OFM["OpenFreeMap (el mapa y las calles alrededor de cada parada, sin clave)"]
    ORS["OpenRouteService (orden y línea del día)"]
    OSM["OSM / Nominatim"]
    GOOGLE["Google Geocoding"]
    VISION["Google Cloud Vision"]
    META["Meta WhatsApp"]
    CLAUDE["Anthropic (Claude)"]
  end
  subgraph NEXT["Next.js 16 · Vercel"]
    PROXY["proxy.ts (sesión)"]
    PANEL["(app) panel · server actions"]
    API["api/whatsapp · send · status · webhook"]
    LECT["api/lectura (spec 005)"]
    GEO["api/geocodificar (spec 016)"]
    TXT["api/texto (spec 005)"]
    DIA["api/direccion-ia (spec 018)"]
  end
  subgraph SB["Supabase"]
    PG[("Postgres + RLS + triggers de pago")]
    CRON["pg_cron · 00:30 cierra días · cada hora limpia correlaciones"]
  end
  UI -- "zona que se mira · zona de cada parada (teselas)" --> OFM
  LOCAL -- "coordenadas de paradas (solo de respaldo, spec 031)" --> ORS
  LOCAL -- "dirección" --> OSM
  LOCAL -- "dirección con número (tránsito)" --> GEO --> GOOGLE
  LOCAL -- "foto de la guía (tránsito)" --> TXT --> VISION
  LOCAL -- "actividad / día (RLS)" --> PG
  LOCAL -- "nombre + teléfono en tránsito" --> API --> META
  META -- "respuesta" --> API --> PG
  LOCAL -- "foto de la guía, sin nombre ni teléfono (tránsito)" --> LECT --> CLAUDE
  LOCAL -- "dirección sin ubicar + candidatos, sin nombre (tránsito)" --> DIA --> CLAUDE
  PANEL --> PG
  CRON --> PG
  SW -- "páginas y estáticos" --> NEXT
```

Regla: datos de destinatarios solo en el teléfono; al servidor sube el hecho
(`encomienda_actividad`). La foto de la etiqueta (nombre y teléfono) se lee con ML Kit en el
teléfono y no tiene flecha hacia afuera (spec 021). Ver `docs/PRIVACIDAD.md`.

**Direcciones (spec 016 y 019).** `ubicarDireccion` limpia el texto, consulta Google (solo con
número, por `/api/geocodificar`) y Nominatim y, sin puerta, vuelve a preguntar a Google con el
nombre oficial de la calle, corregido con un
catálogo de calles de Arica que viaja en el código (`geo/geocoding/calles-arica.ts`, generado
de OpenStreetMap con `npm run calles`; Overpass solo recibe el recuadro). Flujo:
`specs/016-ubicar-direcciones/plan.md`. Una calle repetida («Pasaje 1») se resuelve sin red con
los lugares de cada nombre (`lugares-calles.ts`, del mismo `npm run calles`) y las poblaciones del
Plano de Poblaciones municipal (`poblaciones-arica.ts`): la referencia de la guía elige, y si no,
las opciones de la zona de la ruta (spec 035). «X con Y» sin número (o sin él en ninguna de las
dos, según Google) es la esquina, de `esquinas-arica.ts` (los cruces de OpenStreetMap, del mismo
`npm run calles`; `esquinas.ts`, spec 049). Ningún dato nuevo sale del teléfono.

**APK (spec 015).** Capacitor abre la web publicada (`capacitor.config.ts`, `server.url` =
`…vercel.app/conductor`): cada deploy le llega solo. Lo nativo está en `android/` (plugin propio
`Telefono`, `Burbuja`, `EscanerVivo` y `Narrador` (desde la APK 1.18.0: la voz de Android, solo
voces instaladas) en Java, con ML Kit; el plugin del escáner de Google queda en la APK 1.16 pero la web
ya no lo usa desde el 2026-12-02) y la web lo usa solo a través de
`src/lib/nativo/`, que fuera de la APK cae a lo de la web (`tel:`,
Screen Wake Lock, Google Maps por enlace). ARES no guía (spec 020): los km de la parada abren la
app Google Maps y encima queda la burbuja (`BurbujaServicio`, servicio en primer plano
`specialUse` con una ventana sobre otras apps), que dibuja la vista que manda la web y le devuelve
cada toque. Navegando va achicada y se abre sola al llegar a la parada: escucha la ubicación pasiva
que ya pide Google Maps (`BurbujaLlegada`, tipo `location`, solo mientras está en curso). Con la
burbuja en curso, `WebViewAres` impide que la WebView congele la página atrás (la 156 la congela al
minuto y los toques no se guardaban); la web lo atiende con las mismas funciones de la tarjeta (`botones-parada.ts`).
Contrato: `specs/020-burbuja-google-maps/contracts/burbuja.md`.
`public/sw.js` guarda páginas y estáticos de `/conductor` (red primero, caché
sin señal) para abrir la ruta en modo avión. En frío sin conexión la WebView manda la página a la red
mientras despierta al service worker, esa falla llega primero y la APK muestra
`capacitor/www/sin-senal.html`, que reintenta sola una vez (APK 1.18.0; `errorPath` le pasa la dirección
de vuelta en `?volver=`) y entonces abre la copia; sin copia, el service worker responde la misma
pantalla «Sin conexión» con «Reintentar» (ensayo 2026-12-03). Reinstalar hace falta solo si cambia `android/`; entonces
`APK_VERSION_MINIMA` y `APK_URL` (Vercel) hacen que la app lo avise.

## 2. Datos

### Servidor (Postgres, `supabase/migrations/0001–0007`; 0006 renombra a conductor y 0007 agrega los indicadores, 2026-10-25)

```mermaid
erDiagram
  auth_users ||--|| perfiles : id
  auth_users |o--o| conductores : user_id
  empresa ||--o{ conductores : empresa_id
  empresa ||--o| encomienda_reglas_pago : "1 por empresa"
  empresa ||--o{ encomienda_periodos_facturacion : ""
  encomienda_periodos_facturacion ||--o| encomienda_ingresos_reales : periodo_id
  conductores ||--o{ encomienda_actividad : conductor_id
  conductores ||--o{ encomienda_jornadas : "conductor_id (único por fecha)"
  conductores ||--o{ encomienda_pagos : "conductor_id (único por fecha)"
  conductores ||--o{ encomienda_whatsapp_correlaciones : conductor_id
```

Las tablas conservan sus nombres hasta la spec 002 (US2); en el código ya tienen el del glosario:

| Tabla | Tipo |
|---|---|
| `conductores` · `perfiles` · `empresa` | `Conductor` · `Perfil` · `Empresa` |
| `encomienda_jornadas` | `DiaTrabajo` (+ `asignados`, `contactados` que manda el teléfono, 0007) |
| `encomienda_actividad` | `Actividad` |
| `encomienda_pagos` | `PagoDelDia` (con `TarifaDelDia`) |
| `encomienda_reglas_pago` | `ReglaDePago` |
| `encomienda_whatsapp_correlaciones` | `Aviso` (copia temporal del aviso) |
| `encomienda_periodos_facturacion` · `encomienda_ingresos_reales` | `PeriodoFacturacion` · `IngresoReal` |
| `encomienda_calles_aprendidas` (0009, spec 044) | `CalleAprendidaFila`: calle escrita → oficial, sin número de casa ni nada de una persona; el conductor la lee y aprende por `encomienda_aprender_calle()`, el jefe además borra. Sin `empresa_id` (una sola empresa) |

Campos completos: `src/types/db.ts` (tipo `Database`, el que usan los clientes de Supabase);
vista esencial: `docs/CLASES.md` §1. Todas llevan `empresa_id` (trigger
`set_empresa_id()`) y RLS.

| Lógica en la base | Qué hace |
|---|---|
| `private.encomienda_congelar_dia()` + triggers en actividad y días | al cerrar el día, calcula el día y lo escribe en `encomienda_pagos` con la tarifa vigente |
| `encomienda_repreciar_dia()` / `encomienda_valorar_dia()` | cambiar la tarifa de un día ya congelado, uno a uno |
| cron 00:30 | cierra días olvidados |
| cron horario + trigger de cierre | borra correlaciones de WhatsApp (cierre, aplicada o 72 h) |

`src/lib/encomiendas/pago.ts` copia la aritmética solo para la vista previa
(`pruebas/base.mjs` verifica que coincidan).

Migraciones: 0001 base (empresa, perfiles y roles, conductores, storage) · 0002 encomiendas y
cálculo del pago · 0003 bloques horarios y correlaciones de WhatsApp (y el `motivo` heredado) ·
0004 botón "Mañana" · 0005 recalcular o valorar un día solo con rol de jefe · 0006 "chofer" →
"conductor" · 0007 indicadores · 0009 calles aprendidas (spec 044; la 0008 la reserva la rama 004). Se corren en orden (SQL Editor o MCP de Supabase), son
re-ejecutables, terminan en un `select` de verificación (todo `true`) y requieren `pg_cron` y
`btree_gist`.

**Acceso.** Roles: `admin` (todo; el primer usuario registrado), `operador` (todo menos crear
cuentas) y `conductor` (su ruta y sus cifras; se invita desde Conductores → "Invitar"). El panel
es solo para `admin`/`operador` y la app solo para `conductor`; RLS repite la regla.

| Dato | Conductor | Jefe / operador |
|---|---|---|
| Nombre, teléfono, dirección, orden de ruta | solo los suyos, en su teléfono, durante el día | no existen en el servidor |
| Conteos de entregadas y no entregadas | los suyos | de todos |
| Reglas de pago, bonos y bloques horarios | los lee | los configura |

### Teléfono (IndexedDB `dashund-encomiendas` v8)

| Store | Clave | Contenido | Relación |
|---|---|---|---|
| `pedidos` | `id` | `Pedido`: destinatario, OF y referencia del paquete, llamada, resultado de la visita (con `eventoResultado`, el id de su evento, opcional, spec 033 G5), su `aviso` de WhatsApp y sus ⚠ guardados (`problemas`, opcional, spec 022: incluye las opciones de lugar de una dirección en duda), la dirección de la etiqueta ofrecida (`direccionEtiqueta`, opcional, spec 049; no es ⚠); `fecha` = su día | `aviso.codigo` ↔ `encomienda_whatsapp_correlaciones` |
| `rutas` | `fecha` | `Ruta`: `orden` de visita + trazado (cerrado: vuelve a `partida`) + `tramos` (dónde empieza y termina cada parada en el trazado; opcional, spec 020) + `inicioReparto` (cuándo salió a repartir; opcional, spec 027, no sale del teléfono) | `orden[]` → pedidos |
| `cola` | `id` | `ActividadPorEnviar`; con `borrar: true` es una corrección: borra ese id en el servidor (spec 033, G5; campo opcional, sin subir la versión) | `id` = `encomienda_actividad.id` (sin duplicados) |
| `fotos` | `id` (índice `por_fecha`) | `Foto` del paquete, JPEG ≤ 1280 px (spec 003) | `Pedido.fotoId`; se borra al cerrarse el pedido y con el día |
| `propuestas` | `fecha` | `PropuestaGuardada`: la ruta propuesta a la vista y sin aceptar (v6, dueño 2026-11-09), con las paradas como id y punto, el trazado y los avisos; vuelve sola al abrir si los pendientes no cambiaron (`generar-ruta/propuesta-guardada.ts`) | paradas → pedidos; se borra al usarla o descartarla y con el día |
| `borradoresGuia` | `fecha` | `BorradorGuia`: «Cargar la guía» leída y sin «Crear pedidos» (v7, dueño 2026-11-13): paso, líneas (OF, destino, teléfono anotado y, de la nómina, sus bultos; spec 036), folio, total, texto pegado, quién leyó y, si se estaba barriendo la nómina, `barrido` (sus votos: OF, direcciones, bultos, el reloj del barrido y qué fila de OF salió debajo de cuál, sin nombres, para seguir la misma lectura; specs 034 y 036). Al abrir la app con uno, se vuelve a esa ventana en su paso (`_hooks/use-borrador-guia.ts`); las fotos sin leer no se guardan | se borra al crear los pedidos o descartar lo leído y con el día |
| `callesAprendidas` | `escrita` | `CalleAprendida` (v8, spec 044, dueño 2026-11-20): calle escrita → oficial, con su fuente (conductor, IA confirmada o Google), confirmaciones y `porEnviar`. Sin datos de nadie: **no** está en `STORES_DEL_DIA` (sobrevive al día y al cierre de sesión). `local/calles-aprendidas.ts` la sube y la trae de Supabase (en modo prueba no sube) y la pone en la memoria de `ubicarDireccion` (`geocoding/aprendidas.ts`) | ↔ `encomienda_calles_aprendidas` |
| `dias` | `fecha` | `ResumenDia`: solo cifras de un día ya borrado (spec 007): entregas, cobros sumados y pedidos por origen de carga (005), sin datos de destinatarios. Quedan los últimos 60 días (`DIAS_DE_RESUMEN`), salvo uno con eventos en la `cola` | inicio y cierre → `encomienda_jornadas` si la ruta ya no está |

Formas en `local/almacen/tipos.ts`; `idb.ts` (`FilaDe`) tipa cada store y solo `almacen/` lo usa.
v3 (specs 009 y 011) fundió la parada y el aviso en el pedido y renombró los campos al glosario
(`docs/CLASES.md` §0): la migración corre al abrir, en la transacción de versión
(`almacen/migrar.ts`).

El nombre de la base no se cambia (dejaría huérfanos los datos). Un pedido es de un solo día:
lo no entregado se tacha y no pasa al siguiente; si vuelve a salir, se escanea de nuevo (specs 009 y 012).

**Borrado (spec 007, `almacen/borrado.ts`).** Al cerrarse el día el conductor ve "No entregados"
y confirma: en una transacción se escribe el `ResumenDia` y se borran pedidos y ruta de esa fecha
(`STORES_DEL_DIA`), poda los `dias` de más de 60 días y olvida lo que quedó en memoria con puntos de
destinatarios (matriz, Google, accesos, fotos del mapa de cada dirección). Un día anterior que quedó con
datos se muestra y borra al abrir la app, antes del día nuevo; las fotos y propuestas de días anteriores
sin pedidos se borran sin mostrar nada (`borrarSueltos`, spec 033 G5). Cerrar sesión borra todo (con aviso), y también una cuenta sin ficha o desactivada,
pero solo cuando el servidor lo confirmó: un error de red nunca borra. La `cola` no se toca.
Cerrar sesión (spec 033, dueño 2026-11-13; antes al revés, spec 017 E12) va en este orden: la server
action `cerrarSesion` (sin redirigir) → con `ok`, `borrarDatosDestinatarios` → `/login`. Sin señal no
se cierra ni se borra nada. Si el borrado falla con la sesión ya cerrada, queda la marca
`ares.borrado-pendiente` en localStorage (sin datos) y `/login` lo termina (`BorradoPendiente`).
Es el mismo componente en el menú, «No se pudo abrir tu ruta» y la cuenta sin vincular
(`(conductor)/cerrar-sesion.tsx`, `local/salida.ts`).

**Service worker (`public/sw.js`).** Guarda solo el cascarón (páginas `/conductor/*` y `/_next/static/`,
que incluye la red de calles y MapLibre, y desde la spec 047 el worker de MapLibre, red primero: el
`Worker` que crea MapLibre no pasa por el service worker, así que la página lo lee con fetch y lo
entrega como blob, `lib/geo/worker-mapa.ts`). Una redirección de Next que llega como 200
(`__next-page-redirect`, por `loading.tsx`) no se guarda, y un 5xx del servidor no tapa la copia; las
teselas del mapa son de otro origen y no las guarda: las guarda la página (abajo). Al activarse no borra
`ares-mapa-*`. Cada copia lleva el día de su último uso
(`x-ares-usado`) y lo que no se usó en 30 días se borra una vez al día; la página de inicio nunca
(spec 033, G5: cada deploy dejaba su JS para siempre).

**Mapa sin conexión (spec 047, `lib/geo/mapa-guardado/`).** MapLibre pide todo lo de OpenFreeMap con
el protocolo `ares-mapa://` (su `transformRequest`) y `cargarRecurso` lo atiende en el hilo principal,
también lo que piden sus workers: teselas, letras e íconos, primero la copia; el estilo y el índice de
teselas, primero la red con tope de 4 s. Cache Storage `ares-mapa-v1` (datos públicos, fuera de
`STORES_DEL_DIA`; sello de uso y 30 días). Una vez al día con conexión y ruta se baja una caja fija de
Arica (z10–12 la provincia, z13–14 la ciudad: 98 teselas, 3 fuentes, íconos; ~2 MB), y de nuevo si la
copia desapareció. Sin estilo, el mapa sigue con un fondo liso (`_mapa/crear-mapa.ts`).

```
GPS ─► use-ubicacion-actual ─► use-navegacion-ares ─┬─► use-hacia-parada (tramo del día | desvío) ─► línea naranja, km, rumbo
                                                     ├─► geo/desvio ─► geo/red/desde-el-auto (red propia, sin consultas)
                                                     └─► _mapa/use-camara (auto + ~800 m por delante, zoom 15–17)
MapLibre ─► ares-mapa:// ─► geo/mapa-guardado (Cache Storage) ─► OpenFreeMap solo si falta
Los km de la parada ─► use-burbuja.navegar() ─► Google Maps con la burbuja (como en la spec 020)
```

## 3. Flujos

El día del conductor, paso a paso: `AGENTS.md`, "El flujo del conductor". Abajo, cómo viajan los
datos en dos de esos pasos.

Armar la ruta (spec 031) no sale del teléfono: paradas → red de calles propia (`geo/red/`, un archivo
generado de OpenStreetMap que queda guardado por el service worker) → matriz con rumbo → orden y
sentido de paso → trazado. ORS queda de respaldo, detrás de `geo/ruta-por-calles.ts` y de
`generar-ruta/red-del-dia.ts`.

```mermaid
sequenceDiagram
  participant T as Teléfono
  participant PG as Postgres
  T->>T: marcar entregado → ActividadPorEnviar (retenido para deshacer)
  T->>PG: upsert encomienda_actividad (mismo id)
  T->>T: cambiar una parada cerrada (< 12 h) → en la cola: {id viejo, borrar} + evento nuevo
  T->>PG: upsert del nuevo, después delete encomienda_actividad where id = viejo (RLS: los suyos, < 12 h)
  PG-->>T: 0 filas y el evento sigue → rechazado («pasó el plazo», en «Tu día»)
  T->>PG: upsert encomienda_jornadas.cerrada_en
  PG->>PG: trigger → congelar_dia → encomienda_pagos
```

```mermaid
sequenceDiagram
  participant T as Teléfono
  participant S as api/whatsapp
  participant M as Meta
  T->>S: send al confirmar la ruta (nombre + teléfono en memoria)
  S->>M: "¿Estarás en tu domicilio?" Sí, estaré · Mañana · Otro horario
  M->>S: webhook (HMAC) → correlación
  T->>S: status cada 30 s → aplica en IndexedDB → confirma → se borra
  T->>T: Mañana → no entregado · bloque → reordena la ruta en curso → aviso
```

**Propuestas de ruta:** una por defecto; alternativas ("La más corta", "Respeta horarios",
"Confirmados primero") solo si cambian de verdad el tiempo, la distancia, lo que se alcanza a
entregar o el cumplimiento de los bloques, con un máximo de tres. Generar siempre tres
multiplicaría las consultas de trazado y le haría elegir al conductor entre opciones iguales.

## 4. Carpetas (actuales)

```text
src/
├── proxy.ts                      sesión Supabase por request (lib/supabase/sesion-proxy); no pasa por las 4 API del conductor que se verifican solas con conductorDeLaApi (geocodificar, direccion-ia, lectura, texto: lista exacta, spec 038). Esas 4 mandan Server-Timing (auth, proveedor: solo cifras) y /api/direccion-ia contesta 429 si Anthropic limita la tasa
├── app/(app)/                    panel: encomiendas (dia/_componentes) · conductores (_componentes) · configuracion · @modal
├── app/(conductor)/conductor/    PWA y APK: encomiendas (pantalla, que solo une · _componentes: parada activa, carril, hoja, ventanas · _hooks: navegación en ARES (los km a Google Maps y la descarga del mapa; spec 047), hacia la parada (km por el tramo de la línea del día o por el desvío), botones de la parada (los de la tarjeta y la burbuja), burbuja, acciones de la parada, propuesta, botón atrás · _mapa: ruta-mapa (MapLibre + OpenFreeMap, spec 019), estilo, cámara (en reparto, «Navegar» y «Centrar» encuadran el auto y ~800 m de línea por delante, spec 047), crear-mapa (worker, mapa guardado, respaldo sin estilo), encuadre de la propuesta, marcadores, capa-paradas: las paradas y su dirección dibujadas por el mapa —WebGL, con choque de símbolos: nunca una sobre otra—, no como elementos de la página) · diagnostico (APK)
├── app/(conductor)/tema-dashund  el tema de la app del conductor (diseño "Plano" con el naranja de Dashund; redefine cálidos los tokens de globals.css; las letras, Manrope + IBM Plex Mono, las carga `app/layout.tsx` para las dos apps desde la spec 042); solo lo carga el layout del conductor. Los botones salen de `_componentes/botones.ts` (spec 041)
├── components/marca/logo-dashund  el logo de Dashund («Estela», 2026-11-23: un salchicha corriendo con estelas y el lomo calado en «d», ancho 2,44 : 1; `animado` estira el lomo): inicio de sesión, menú, panel, pantallas de carga; public/dashund.svg es el mismo dibujo y de ahí salen el favicon (app/icon.svg) y los íconos (scripts/generar-iconos.mjs: perro crema sobre placa naranja)
├── components/ui/campo           la caja de texto del conductor: la etiqueta va adentro (52 px, 44 la compacta) y el estado en un renglón debajo; DireccionInput la usa cuando recibe `etiqueta`
├── app/api/                      whatsapp (send · status · webhook) · lectura (IA, solo la guía, spec 005 y 021) · geocodificar (Google, spec 016) · texto (Cloud Vision, la guía, spec 005)
├── components/                   ui (primitivas) · direccion (campo y vista previa: estampilla-mapa saca la foto del mapa y lo destruye, spec 019) · panel (marco del panel)
├── lib/                          una carpeta por dominio, sin archivos sueltos
│   ├── auth/                     sesion · roles · acciones (login/logout/cerrarSesion) · errores (Auth en español) · api-conductor · conductor-de-usuario
│   ├── supabase/                 server · client · admin · sesion-proxy
│   ├── comun/                    fechas · format · forms · utils · uuid · deslizar · telefono · periodo · periodo-servidor
│   ├── encomiendas/              catalogos · estados · pago · periodos · config · paquete · contrato-whatsapp · lectura/ (guía, etiqueta, código de barras)
│   │   └── local/                idb · almacen/ (lecturas, pedidos, ruta, terreno…) · generar-ruta/ (partida, ubicar-pedidos, red-del-dia, estrategias, horarios, pesos, avisos, cambiar-propuesta…) · planificar · replanificar · sumar-a-ruta · reubicar · corregir-direcciones · ubicar-carga · cargar-lineas · fecha-del-dia (sin uso desde G5) · enviar · sincronizar-whatsapp
│   ├── geo/                      coordenada · trazado · hacia-parada (km a la parada activa por su tramo, spec 020) · desvio (cuándo trazar de nuevo desde el auto, spec 047) · mapa-guardado/ (protocolo ares-mapa:// con Cache Storage y descarga de la caja de Arica, spec 047) · plus-code · openrouteservice (MCP) · estilo-mapa (OpenFreeMap "Liberty" con edificios planos y el worker de MapLibre, que copia scripts/copiar-worker-mapa.mjs a public/) · worker-mapa (ese worker leído de la copia como blob, para que arranque sin conexión) · matriz (distancias por calle con ORS, por bloques, en memoria) · ors/ (cliente · direcciones: línea del día y sus tramos por parada, sin reversa en calles estrechas · vuelta: tipo de calle) · acceso (la calle por donde se llega a una parada pegada a una troncal) · teselas (las calles de las teselas de OpenFreeMap) · geocoding/ (consulta · calles · calles-arica generado · lugares + lugares-calles generado y poblaciones + poblaciones-arica generado del plano municipal: calles repetidas, spec 035 · referencias · dos-calles (vale la que tiene el número, spec 048) · esquinas + esquinas-arica generado («X con Y», spec 049) · calle-repetida · google · nominatim · sugerir · codigo · completar-numero · ubicar) · direccion-ia/ (contrato · servidor · cliente: corregir con IA, spec 018) · red/ (spec 031: red-arica generado, con el nombre de cada calle desde el 2026-12-03 · codigo · grafo · pegar · entrada (dónde se entrega: condominio o la calle de la dirección) · nombres (la calle que nombra la dirección, entre los nombres de la red) · caminos · tiempos · matriz-con-rumbo · trazado-propio · desde-el-auto (spec 047) · medir) · ruta-por-calles (la puerta al trazado: la red propia y, si falta, ORS)
│   ├── rutas/orden-paradas/      exacto · construccion · mejora · perturbacion · descarga · con-horarios · sin-congelar · con-rumbo · con-rumbo-jugadas · con-rumbo-busqueda · descarga-con-rumbo (spec 031)
│   ├── whatsapp/                 meta · correlacion
│   ├── conductores/              vencimientos
│   └── nativo/                   entorno · telefono · llamada · escaner · escaner-vivo (cámara en vivo, spec 028) · version (APK) · mapas · burbuja (la parada sobre Google Maps, spec 020)
└── types/db.ts                   tablas + `Database` para supabase-js (valida pruebas/esquema.mjs)
public/sw.js                      caché de /conductor para abrir sin señal
capacitor.config.ts · capacitor/www/   APK: URL que abre · página sin señal
android/ · .github/workflows/apk.yml   proyecto Android y su build (AGENTS.md, "Comandos")
mcp/ · pruebas/ (658) · supabase/migrations/ (0001–0007) · specs/
```

Reglas de capas (A1–A10): `pruebas/arquitectura.test.mjs`. Estructura objetivo y lo que falta:
`specs/002-reestructuracion-codigo/plan.md`. Acceso por rol: §2, "Acceso".
