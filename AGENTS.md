# AGENTS.md — ARES, reparto de encomiendas de Dashund
App que suple al pioneta: ayuda a un conductor de Arica a ubicar direcciones, armar la mejor ruta,
contactar al receptor y registrar cada entrega, y le deja al jefe los conteos para calcular el pago.
La prioridad es entregar más en menos tiempo, con pocos toques.

## Ahora: dejar la app lista para un día real (dueño, 2026-11-09)
**La tarea fundamental de ahora es dejar la aplicación lista para probarla en un día real, sin que
ninguna feature deje tirado al conductor.**
- Se pule lo que el conductor usa en los seis pasos del flujo (abajo): que cada paso funcione de
  punta a punta en la APK, sin señal, sin cupo de un proveedor y con guías y etiquetas reales.
- Lo que no tiene que ver con el día real está postergado (`specs/README.md`, «Después del día
  real»). No se empieza ni se retoma sin que el dueño lo pida; un detalle que aparece y no afecta el
  día real se anota ahí y no se hace.
- Una feature que no alcanza a quedar firme no va a medias: se le muestra al dueño para decidir si
  se apaga ese día.
- Lo que falta, incluido lo que le toca al dueño, está en `specs/README.md`, «Preparar el día real».

## El flujo del conductor
Es lo más importante del proyecto: todo cambio en la app del conductor se mide contra este flujo.

1. **Cargar la guía.** El conductor saca 3 o 4 fotos de su guía de despacho, según cuántos
   paquetes traiga. Con eso la app sabe la OF y la dirección de cada pedido, y los ubica.
2. **Resolver los ⚠ de la guía.** Una dirección en duda (sin ubicar, una calle que existe
   en dos o más lugares, o sin el número) se resuelve **antes** de armar la ruta: el conductor
   elige el lugar o llama al receptor (el teléfono se consulta en Infologistic). Desde la spec 050
   (dueño, 2026-11-30) «Cargar guía» no deja seguir mientras quede una («Resuelve N direcciones
   para seguir»), y si la app se cierra a medias vuelve a abrir en «Listo».
3. **Armar la ruta,** con los criterios de "Rutas" (bultos, km, tiempo, éxito por parada y
   ganancia).
4. **Cargar el auto.** Para ordenar los paquetes en el auto según la ruta, el conductor pasa por
   todas las etiquetas, así que ahí se escanea cada paquete. El código de barras dice en qué parada
   va («PARADA n de N»), y la etiqueta completa el nombre, el teléfono y el POR PAGAR. Lo que pide
   decidir el escaneo (otra dirección en la etiqueta, un paquete fuera de la guía) se decide ahí
   mismo, sin ⚠. La ruta es la misma con la que se carga el auto.
5. **Recorrer.** Con el auto cargado, cada pedido tiene todos sus datos para subir el éxito por
   parada. Guía ARES con su mapa (Google Maps queda de respaldo, con la burbuja de ARES encima); al
   acercarse a un pendiente, se llama con un toque, y cada parada se cierra como entregada o no
   entregada.
6. **Cerrar el día.** Se muestra la lista de no entregados, se borran los datos del día y al jefe
   le llegan los conteos.

## Stack y estructura
Next.js 16.4 (App Router) + Supabase, publicado en Vercel. Node.js 24. Dos experiencias que no
comparten layout: el panel del jefe (escritorio) y la app del conductor (APK Android o PWA).

- **Este Next.js no es el de tu entrenamiento**: lee la guía en `node_modules/next/dist/docs/`
  antes de escribir código. El middleware se llama Proxy (`src/proxy.ts`).
- TypeScript estricto, React 19, Tailwind 4 (`cn()` de `lib/comun/utils`), íconos `lucide-react`.
- Supabase: Postgres + RLS + `pg_cron`, un solo proyecto (gratis; se pausa si queda inactivo).
  Migraciones `supabase/migrations/0001–0007` y 0009 (la 0008 la reserva la rama 004); la siguiente es la 0010.
- Teléfono: IndexedDB `dashund-encomiendas` v8 (la siguiente versión libre es la v9). Mapa:
  MapLibre + OpenFreeMap.
- APK: Capacitor 8, paquete `cl.dashund.ares`. Abre `https://proyecto-ares-five.vercel.app/conductor`,
  así que cada deploy le llega solo. Lo nativo está en `android/` (plugins `Telefono`, `Burbuja`,
  `EscanerVivo` y `Narrador`, ML Kit) y la web lo usa solo a través de `src/lib/nativo/`.
- Proveedores: OpenRouteService (respaldo de la matriz y el trazado: la ruta se arma con la red de
  calles propia, spec 031), Google Geocoding (número de casa) y OSM/Nominatim
  (calles y lugares),
  ML Kit en el teléfono (la etiqueta) y Google Cloud Vision (texto de la guía), Anthropic (guía y
  direcciones sin ubicar) y Meta WhatsApp (en pausa). Mapbox salió en la spec 019. Las variables
  están en `.env.example`.
- Pruebas con `node:test`, sin framework (`pruebas/`). Servidor MCP de datos geo en `mcp/`
  (registrado en `.mcp.json`).
- **Todo lo que falta desarrollar** está en `specs/`, una carpeta por feature. El
  índice, el próximo número y cómo se trabaja por ramas están en su `README.md`. Spec Kit: la
  constitución está en `.specify/memory/constitution.md` (v1.4.0). Prioridad: el día real (arriba);
  el panel y los pagos van después.

```text
src/
├── proxy.ts                    # sesión de Supabase por request
├── app/(app)/                  # panel: encomiendas, conductores, configuración
├── app/(conductor)/            # app del conductor: conductor/encomiendas (pantalla.tsx + _componentes, _hooks, _mapa) · diagnostico · tema-dashund
├── app/api/                    # whatsapp · lectura (IA) · texto (Vision) · geocodificar (Google) · direccion-ia
├── components/                 # ui (sin dominio) · direccion · panel · marca (logo Dashund)
├── lib/                        # una carpeta por dominio, sin archivos sueltos
│   ├── encomiendas/            # catálogos, estados, pago, paquete, lectura/ · local/ = el teléfono (almacen/, idb, generar-ruta/, planificar…)
│   ├── geo/                    # coordenada, trazado, red/ (la red de calles de Arica y el motor de rutas propio), matriz (ORS), ors/, geocoding/, direccion-ia/, plus-code
│   ├── rutas/orden-paradas/    # optimizador del orden de paradas
│   ├── nativo/                 # única puerta a la APK, con respaldo web
│   └── auth/ · supabase/ · comun/ · whatsapp/ · conductores/
└── types/db.ts                 # esquema Postgres (`Database`)
android/ · capacitor/ · capacitor.config.ts   # la APK
supabase/migrations/            # SQL re-ejecutable; cada una termina en un select de verificación
pruebas/ · mcp/ · scripts/ · specs/ · docs/
```

## Documentos: cuándo leer cada uno
Este archivo alcanza para la mayoría de las tareas. Los demás no se leen siempre: solo cuando la
tarea toca lo que cubren, y solo la parte que hace falta. La excepción es `MEMORY.md`, que se lee al
empezar.

| Documento | Leerlo cuando la tarea… |
|---|---|
| `MEMORY.md` | empieza (estado del proyecto y decisiones recientes) |
| `docs/ARQUITECTURA.md` | cambia un límite del sistema, una tabla, un store, una ruta de API, un proveedor o una carpeta; o necesita saber cómo viaja un dato (teléfono ↔ servidor ↔ proveedores) o quién accede a qué |
| `docs/CLASES.md` | crea o cambia un tipo, un estado, un módulo o un nombre del dominio; necesita el glosario (§0), los estados (§2), el armado de rutas (§2) o en qué archivo está algo (§4) |
| `docs/HOJA-DE-RUTA.md` | decide qué hacer después, empieza una spec nueva o propone cambiar el algoritmo de rutas (ahí está lo que ya se midió y se descartó) |
| `docs/PRIVACIDAD.md` | agrega o cambia un proveedor, manda datos de destinatarios fuera del teléfono o toca el borrado (el proveedor se registra ahí; A10 lo verifica) |
| `docs/WHATSAPP.md` | toca los avisos, la plantilla de Meta o `api/whatsapp`, o va a activar WhatsApp |
| `specs/README.md` y la carpeta de la feature | trabaja en una feature o anota una nueva: su `spec.md`, `plan.md` y `tasks.md`, y `quickstart.md` para verificar a mano |
| `.specify/memory/constitution.md` | crea o revisa una spec o un plan (los comandos `/speckit-*` la leen solos) |
| `pruebas/README.md` | escribe o arregla pruebas, o una prueba pasa y el comportamiento real falla (fixtures viejos) |
| `mcp/README.md` | toca el servidor MCP |
| `node_modules/next/dist/docs/` | escribe código de Next.js: solo la guía de lo que se toca (rutas, server actions, Proxy, caché) |

`README.md` es para quien llega al repo en GitHub; el agente no lo necesita.

## Comandos
PowerShell, desde la raíz.

```powershell
npm install
npm run dev              # http://localhost:3000 (antes copia el worker de MapLibre a public/)
npm run build
npm run lint
npm test                 # sin red ni base de datos (~40 s)
npm run test:base        # esquema de encomiendas y cuenta del pago contra la base real (solo lectura)
npm run test:esquema     # cada campo de src/types/db.ts existe en la base
npm run mcp              # servidor MCP geo (stdio)
npm run calles           # regenera los catálogos de calles, lugares y esquinas de Arica desde OSM
npm run red              # regenera la red de calles de Arica desde OSM (una consulta a Overpass, gratis)
npm run medir            # mide el armado con la red propia sobre el día de prueba (sin red ni cupo)
npm run medir:lectura    # mide los escáneres (etiqueta y nómina) con lecturas simuladas (sin teléfono ni red)
npm run sondear          # mide los buscadores de direcciones (gasta 27 consultas de Google y 27 de ORS)
```

Para probar en el teléfono hace falta HTTPS: `npx ngrok http 3000`.

APK en GitHub: tag `apk-v1.2.3` (o Actions → APK → Run workflow); la firma y sus secretos están en
`specs/015-app-android/quickstart.md`. El build local contra el PC (JDK 21, adb, `CAP_SERVER_URL`)
y la depuración están en la skill `apk-local`. Sin `CAP_SERVER_URL`, la APK apunta a producción.

## Skills y hooks
Las skills viven en `.agents/skills/` (las usan Cursor, Copilot y OpenCode) y están enlazadas en
`.claude/skills/`. Claude Code carga cada una sola cuando la tarea lo pide. Git no guarda los
enlaces: en un clon nuevo, `node scripts/enlazar-skills.mjs` los crea.

- Propias, una por tema; cada una trae el porqué de sus reglas, los archivos, las pruebas, lo
  pendiente y los docs que no calzan con el código:
  - `rutas-ares`: armar la ruta y ordenar las paradas.
  - `direcciones-arica`: ubicar las direcciones (Plus Code, buscadores, IA, calles repetidas).
  - `lectura-starken`: la guía de despacho y la etiqueta (código de barras, OF, POR PAGAR).
  - `base-local-idb`: la base del teléfono (stores, versiones, cola, borrado del día).
  - `privacidad-destinatarios`: qué dato va a dónde, y checklists por tipo de cambio.
  - `recorrer-conductor`: verificar una pantalla como el conductor.
  - `apk-local`: compilar e instalar la APK contra el PC.
- De terceros (`skills-lock.json`): `debugging-capacitor`, `capacitor-best-practices`,
  `capacitor-security`, `capacitor-plugin-development`, `safe-area-handling`,
  `property-based-testing`, `verification-before-completion`, `web-design-guidelines`,
  `systematic-debugging`, `grill-me` y `find-skills`. Si una contradice este archivo, manda este
  archivo. Lo que recomiendan y en ARES **no** se hace sin preguntar:
  - Quitar `server.url` de la APK, pasar los datos del día de IndexedDB a SQLite, un CSP estricto
    de `index.html` (ARES es Next.js) o `CapacitorHttp` global (cambia el `fetch` de toda la app).
  - Correr `npx @capgo/...@latest`, instalar plugins `@capgo/*` o usar Capgo Live Updates: es
    código y dependencia de terceros.
  - Agregar `fast-check` u otra dependencia de pruebas: las pruebas son `node:test` sin framework.
  - De `capacitor-plugin-development`, solo sirve la parte de Android: los plugins viven en
    `android/app/src/main/java/cl/dashund/ares/`, el respaldo web en `src/lib/nativo/`, no hay iOS
    ni paquete npm (nunca `npm publish`), y los datos de una llamada no se escriben en el log.
  - Borrar código de `MainActivity` o tocar `capacitor.config.ts`/`android/` por las barras del
    sistema (`safe-area-handling`): primero medir en el teléfono.
- Hook `.claude/hooks/revisar-commit.mjs` (en `.claude/settings.json`): antes de cada `git commit`
  busca teléfonos, RUT, correos, `.env`, claves y fotos, y pide confirmación si encuentra algo. Las
  direcciones no las detecta: hay que mirarlas en el diff.

## Ramas y publicación
- `main` es producción: Vercel publica cada push (proyecto `proyecto-ares`) y la APK lo carga.
  Solo entra lo terminado y verificado.
- Cada feature se desarrolla en su propia rama, creada desde `main` y con el nombre de su carpeta
  en `specs/` (`021-lector-etiquetas`). Vuelve a `main` cuando pasa la verificación
  y el dueño lo aprueba, con `git merge --no-ff` (un commit de merge por feature, para poder
  revertirla entera), y después la rama se borra (local y en `origin`). En `main` no se commitea
  código directo; solo se anota ahí la feature nueva (reserva el número). En la rama se edita solo
  la fila de su feature en el índice. Los pasos están en `specs/README.md`.
- Cada rama genera un preview en Vercel (detrás del login de Vercel), para probar antes de pasar a
  `main`.
- `respaldo-mapbox` guarda la última versión con Mapbox. En ella no se trabaja.
- Publicar con el día del conductor cerrado y la cola enviada: un cambio en la base del teléfono
  puede borrar lo que tenga guardado.
- CLI de Vercel: `npx --yes vercel@latest …`, sobre una copia hecha con `git archive HEAD` para que
  `.env.local` no se suba.

## Convenciones
- Idioma: español de Chile. Textos visibles, comentarios, identificadores y nombres de archivo en
  español (`tarjeta-parada.tsx`, `ubicarDireccion`, `STORES_DEL_DIA`).
- Glosario único para código, pantalla y docs (`docs/CLASES.md` §0): `Pedido`, `Ruta`, `Parada`
  (solo en pantalla), `DiaTrabajo`, `ActividadPorEnviar`/`Actividad`, `PagoDelDia`. Se dice
  **conductor** y **día de trabajo**. No se usa "hub". Las tablas de la base tienen sus propios
  nombres (`encomienda_jornadas` = `DiaTrabajo`…); la equivalencia está en `docs/ARQUITECTURA.md` §2.
- No hay Prettier; ESLint de Next (`npm run lint`). Sangría de 2 espacios, comillas dobles, punto y
  coma y el alias `@/`.
- Archivos en kebab-case, componentes exportados en PascalCase (`export function TarjetaParada`) y
  hooks en `use-*.ts`. Las carpetas privadas de una ruta son `_componentes/`, `_hooks/` y `_mapa/`.
  `pantalla.tsx` solo une piezas.
- Los comentarios explican el porqué y citan la spec que lo pidió ("spec 017, N4"), no el qué.
- Capas (`pruebas/arquitectura.test.mjs`, A1–A10):
  - `app → components → lib`: `lib` no importa de `app` ni de `components`, y `components/ui` no
    lleva lógica de dominio.
  - Solo `almacen/` toca `idb`, y solo `lib/nativo/` importa `@capacitor/*`.
  - Un módulo que lee un secreto lleva `import "server-only"`. `lib/encomiendas/local/` no se
    importa desde el servidor.
  - Toda consulta a Supabase va tipada con `Database`, sin casts.
  - Un archivo de más de ~400 líneas se divide al tocarlo.
- Diseño del conductor, «Plano» (`tema-dashund.css`; solo lo carga el layout del conductor):
  - Colores: naranja Dashund `#d4531a` en el mapa y `#c4491a` en los botones con texto blanco
    (para cumplir AA), con neutros cálidos.
  - Tipografía: Manrope, más IBM Plex Mono solo para OF, km y horas.
  - Ningún estado depende solo del color.
  - Nada de degradados, neón, Inter/Roboto ni tarjetas con franja lateral.
  - Botones de `_componentes/botones.ts` (48 px; 44 dentro de una tarjeta; los de ícono, 48 × 48;
    los redondos del mapa, 44), fichas sólidas de `fichas.ts` (color lleno, texto blanco y sombra
    del mismo color; lo neutro, con contorno; las suaves, solo en las filas de una lista larga,
    como la ruta propuesta), el número de parada (`num-parada.tsx`), y
    pantalla completa, hoja, cabecera blanca, tarjetas y listas de `_componentes/superficies.ts`.
    La hoja tiene dos alturas, como antes del rediseño: cerrada (la cabecera medida: la parada con
    su foto, OF, pago y botones) y abierta (78 %). La alta (alto visible − 68) es solo para lo que
    antes era pantalla completa: Editar y Nuevo pedido, Cargar guía y Cerrar día (dueño, 2026-11-30;
    spec 050, `_hooks/alturas-hoja.ts`, `ventana-hoja.tsx`); escaneando la nómina, toda la altura
    (`completa`). Capas con nombre
    (`z-mapa` … `z-bloqueo`) y radios de la escala (`full`, `2xl`, `xl`, `rounded-t-hoja`,
    `rounded-campo`, `rounded-tarjeta`), en `globals.css`. Referencia visual:
    `specs/050-rediseno-conductor/diseno/`. Grises y sombras con los tokens (`surface`,
    `border-strong`, `shadow-*`), sin hex sueltos, y letra de 12 px como mínimo (spec 041).
- Lenguaje de pantalla del conductor (dueño, 2026-11-15: «más profesional, como una aplicación
  corporativa de transportes»; referencia: Spoke y Google Maps):
  - Botones: infinitivo + objeto, sin artículo («Optimizar ruta», «Cargar guía», «Encender linterna»).
  - Estados y avisos: cortos e impersonales. La app no habla en primera persona («No se detecta
    texto», no «No veo texto») ni le cuenta al conductor lo que hizo («como pediste»).
  - Errores: qué pasó y qué hacer («No se pudo guardar. Vuelve a intentarlo.»).
  - Vocabulario: conexión (no «señal»; «señal de GPS» sí), dispositivo (el aparato; «Teléfono» es
    el del destinatario), cuota (no «cupo»), encender, agregar (no «sumar»), aquí, vehículo,
    escanear la nómina (no «barrer»), optimizar y recalcular la ruta (no «armar» ni «rehacer»),
    descargar, manualmente, «de todos modos» (no «igual»), tomar una foto. Trato de «tú» neutro o
    impersonal, sin voseo ni «usted».
  - Es solo lo que se lee en pantalla: en el código, los comentarios y los docs se sigue diciendo
    armar la ruta, barrido, cupo, cargar el auto. Los nombres de antes y los de ahora, en
    `docs/CLASES.md` §0 (las specs y skills anteriores citan los de antes).
- Las pantallas no llevan instrucciones: solo estados, datos y botones. El cómo se usa va en una o
  dos líneas de `_componentes/ayuda.tsx`. Si cambia el nombre de un botón, se cambia también la
  Ayuda.
- Docs y specs concisos: viñetas, y lo que vive en otro documento se enlaza en vez de repetirse.

## Reglas de dominio / trampas conocidas
Los principios están en `.specify/memory/constitution.md`. Esta lista es lo que el código ya decidió
y un agente no debe "corregir".

- **Contexto.** La empresa es **Dashund**: 1 conductor y 1 mandante (Starken, con envíos de Mercado
  Libre), en Arica, con unos 100 destinos al día. Los pedidos llegan en la guía de despacho de
  Infologistic, que no tiene API (no volver a preguntarlo). El nombre, el teléfono y el POR PAGAR
  vienen en la etiqueta; el teléfono también se puede consultar a mano en Infologistic.
- **Datos de destinatarios.** Nombre, teléfono, dirección, OF y fotos viven solo en el teléfono y
  se borran al cerrar el día. Al servidor sube solo el hecho (`encomienda_actividad`).
  - Nunca van al servidor, a los logs ni al repo (comentarios, commits, docs o pruebas). Las
    pruebas usan calles reales con números y nombres inventados.
  - **Lo que identifica a la persona no sale del teléfono** (dueño, 2026-11-07): el nombre, el
    teléfono y la foto de la etiqueta se leen con ML Kit, sin IA ni Cloud Vision (spec 021). La
    guía sí va a la IA, porque no trae datos personales: solo la OF y el destino, sin nombre ni
    teléfono. No se le suman campos de la etiqueta a nada que salga del teléfono.
  - Un store nuevo con esos datos se registra en `STORES_DEL_DIA`.
  - Un error de red nunca borra, y la `cola` no se toca.
- **Proveedores y ley.** Todo proveedor que reciba datos de destinatarios figura en
  `docs/PRIVACIDAD.md` (lo verifica A10). Dashund es encargado de Starken (Ley 21.719). Lo legal se
  cierra antes del lanzamiento oficial y no frena el desarrollo.
- **Un pedido es de un solo día**, sin arrastre. Lo no entregado se tacha y, si vuelve a salir, se
  escanea de nuevo. No se diseña nada en torno a arrastrar pedidos.
- **Resultado.** Es entregado o no entregado, **sin motivo** (spec 012), y no se reintroducen
  motivos sin preguntar.
  - Dejar el paquete con un vecino o el conserje cuenta como entregado.
  - "Dejar como pendiente" manda la parada al final de la ruta.
  - La disponibilidad (lo que dice el receptor) y el resultado son dimensiones separadas.
- **OF.** Se acepta cualquiera que tenga dígitos, del largo que sea: hay OF de distintos largos y
  valen si están en el paquete o en la orden de flete, así que no llevan ⚠ (dueño, 2026-11-06). Se
  quitan los ceros a la izquierda, para que la del código de barras (9 posiciones, con ceros) calce
  con la de la guía. En el paquete no se escribe nada; la parada muestra la OF y su descripción.
- **Pedidos con problemas (⚠).** Un ⚠ es solo algo que el conductor tiene que decidir (dueño,
  2026-11-27, spec 049). Son cinco, y no se agregan otros sin preguntar:
  - **Al leer la guía, antes de armar la ruta:** **sin ubicar** (sin punto: el estado de todo pedido
    que no se pudo ubicar), **calle repetida** (el nombre está en dos o más lugares de Arica) y
    **solo la calle** (sin el número). Ver "Direcciones en Arica". Se resuelven todos en «Cargar
    guía» (spec 050, `lugarPorResolver`): no se sale de «Listo» mientras quede uno, y sin ruta con
    alguno pendiente la app vuelve a abrir ahí (`vuelveAListo`). *En curso en la 050:* quitar el
    aviso dos paradas antes y «Por resolver» del reparto.
  - **Al armar la ruta:** **parada lejana** (muy lejos de las demás) y **horario** (no lo alcanza).
  - **No son ⚠** (no suman en «Por resolver» ni avisan antes):
    - la dirección de la etiqueta distinta de la de la guía: al escanear sale solo la selección
      entre las dos, la leída y la de la guía, sin mensaje (dueño, 2026-12-01;
      `_componentes/elegir-direccion.tsx`), y la decisión queda en el pedido
      (`Pedido.direccionEtiqueta`);
    - el paquete que no está en la guía: «Agregar como pedido» lo deja como cualquier otro;
    - el pedido sin OF (dueño, 2026-11-16: la OF es solo el id; en pantalla, «OF» sola);
    - «Aproximada»: ya no existe (ver "Direcciones en Arica");
    - los bultos sin escanear: cuentan en el contador de la carga y, si no vienen en el auto, van
      a «No entregados».
  - Los ⚠ quedan en el pedido (`Pedido.problemas`, spec 022) y se resuelven arriba de su
    formulario: elegir el lugar entre las opciones guardadas (sin volver a buscar) o «Mantener en
    ruta» (lejana, horario). En las listas se leen «Sin ubicar», «Calle repetida», «Solo la calle» o
    el texto de la lejana y el horario. El aviso dos paradas antes va en la cabecera de ARES y en la
    línea de aviso de la burbuja (solo se ve abierta).
  - Una dirección sin ninguna opción de lugar sigue fuera de la ruta: no hay punto adonde ir.
- **Escaneo de la etiqueta de Starken (spec 005).** Tiene dos partes que no se mezclan: el código
  de barras dice *qué paquete es* y la foto de la etiqueta dice *a quién va*. Se escanea al cargar
  el auto y también desde la parada, cuando le falta el teléfono.
  - **Escáner en vivo (spec 028, APK 1.6.0).** Es el único escáner de etiquetas: el de Google
    (Android cerraba ARES por memoria en 5 de 7 escaneos) salió por completo, con su pantalla, la
    foto y el texto pegado (dueño, 2026-12-02: «quiero eliminarlo por completo»). Sin cámara (sin
    permiso, fuera de la APK) se usa «Ingresar OF» en la misma pantalla; la cámara no se vuelve a
    pedir hasta reabrir el escáner (`use-camara-viva.ts`). La cámara de ARES queda abierta
    debajo de la pantalla y lee el código y el texto de cada etiqueta con ML Kit, sin toques ni red.
    Un dato vale cuando sale igual en ≥ 2 cuadros (`votos.ts`; el teléfono, con 2 votos de ventaja sobre otro número: dueño, 2026-12-01) y al pedido va solo lo firme. Suena
    un tic que sube por cada dato firme, el de pedido leído al quedar completa y dos notas que bajan
    cuando hay algo que decidir (otra dirección, fuera de la guía), que pausa la lectura ahí mismo
    (sonidos «Marimba», elegidos por el dueño). Desde la
    parada se abre el mismo escáner, con el paquete que se espera (C11).
    - **Contra la traba** (fotos del dueño, 2026-11-25: «la cámara se congelaba a ratos» desde la
      segunda etiqueta): la pantalla del día se quita del todo (`camara-sola`), se redibuja solo lo
      que cambió a la vista y el día se recarga agrupado. Con la APK 1.13.0 la foto del paquete sale
      del cuadro (`foto: "cuadro"`, sin la foto en alta: cuadros a 1920×1080) y el texto de una
      etiqueta al revés o de costado se lee girado (`girarTexto`). Cada cuadro lo decide
      `sesion-viva.ts` (puro): una caja es su OF y su bulto (el bulto 2 se cuenta), y POR PAGAR sin
      monto impreso queda «Leída» con «monto por revisar». La salida de la cámara se mide con el
      reloj de los cuadros (una traba no la cierra) y una etiqueta cerrada a medias se sigue
      leyendo si su código vuelve.
  - **Código de barras.** Lo lee el escáner en vivo; sin cámara se escribe la OF. Es un Code 128 de 26 dígitos que empieza con 92: los dígitos 15 a
    23 son la OF y los 24 a 26, el bulto. Cualquier otro número se toma como una OF escrita a mano.
  - La OF sale solo del código o de lo que escribe el conductor, nunca del texto ni de la IA: es la
    llave que une la etiqueta, el pedido y la parada, y un dígito mal leído enlazaría otro paquete.
  - Si la OF está en el día, se muestra «PARADA n de N» (o «SIN RUTA ASIGNADA») y la descripción
    del paquete en lo más grande, y se suma el bulto («Bultos: 1 de 2»). Funciona sin señal.
    Escanear dos veces el mismo bulto no lo duplica: el código trae su número y es la misma caja.
  - **La OF escrita a mano** (código dañado) suma un bulto cada vez que se escribe, con el primer
    número libre, y cuenta para «Cargar vehículo». Si después se lee la etiqueta de esa caja (foto o
    texto) con su número, ese número reemplaza al provisorio. Un código de barras de esa OF con su
    bulto es otra caja y se cuenta (dueño, 2026-12-01; si era la misma caja, «−1 bulto»). Más bultos escaneados que los que se
    sabían suben el total del envío (dueño, spec 027).
  - Si la OF no está en el día: «Este paquete no está en los pedidos de hoy» y el botón «Agregar
    como pedido». En el escáner en vivo esa etiqueta se sigue leyendo (sin pasar a otra caja), y
    el pedido nuevo se abre con lo firme (nombre, teléfono, dirección si se leyó clara, pago);
    al guardarlo quedan su bulto y la foto, y se vuelve a cargar el vehículo (dueño, 2026-11-25).
    Ese paquete en la mano nunca queda sin poder guardarse (dueño, 2026-12-02): si ningún mapa
    conoce su dirección o no hay conexión, entra Sin ubicar y se corrige en «Pedidos fuera de la
    ruta»; con lugares para elegir, se elige (`_hooks/paquete-en-mano.ts`). Guardado o cerrado, se
    vuelve al escáner con lo que pasó a la vista. Un Nuevo pedido a mano sigue pidiendo un lugar.
  - Al cargar el auto, un contador muestra los escaneados sobre el total. Los de la guía que quedan
    sin escanear son los que faltan, y hay que avisarle a Starken. No se listan (dueño, 2026-12-01:
    «es inútil»): en la hoja va «Buscar OF o dirección», que busca entre todos los pedidos del día
    y, si no está, agrega la dirección elegida a la ruta (como Spoke) o abre Nuevo pedido con la OF.
  - **Foto de la etiqueta.** Completa el destinatario, el teléfono (+569), el POR PAGAR con su monto
    (nunca se supone $0; un «$0» impreso sin POR PAGAR sí es «no se cobra», dueño 2026-11-08; la OF
    impresa bajo «Total Monto O.F.» no es el monto, dueño 2026-11-26). En el escáner en vivo, ✎
    junto al teléfono lo corrige a mano y lo leído después no lo pisa nunca, tampoco al volver a leer
    la etiqueta (ML Kit confunde 0/9, 9/3; `Pedido.telefonoAMano`, dueño 2026-12-01; igual el
    teléfono escrito en el formulario o en «Cargar guía»). El nombre, igual: ✎ junto a él en el
    escáner o cambiado en el formulario (`Pedido.nombreAMano`, dueño 2026-12-03). La lee ML Kit en el teléfono, sin IA ni
    red (spec 021), de los cuadros de la cámara en vivo. **Manda la precisión sobre la rapidez**
    (dueño, 2026-11-08): lo que no coincide queda por revisar, y la dirección se compara con la
    guía solo si se lee clara («DIRECCIÓN: …» en su renglón). La foto suelta, leída dos veces a
    2400 y 1600 px, queda solo en Diagnóstico → «Probar etiqueta». La descripción del paquete se
    elige con tres toques (tipo, tamaño y color) en el formulario del pedido.
    El lector (`lectura/etiqueta/`) separa la zona del destinatario de la del remitente y no cruza
    renglones; un formato nuevo se suma en `formatos.ts` con su caso de prueba, sacado con
    Diagnóstico → «Probar etiqueta» → «Copiar anonimizado» (con la APK 1.17.0, con la caja de cada
    renglón). Los formatos de hoy están congelados (`etiqueta-dorada.test.mjs`): lo nuevo va por
    delante de `leerEtiqueta` (`posicion.ts`: dos columnas en orden y, con la caja del código, solo
    el texto de su etiqueta) o por detrás (votos: un cuadro con el teléfono en duda no vota), y lo
    que queda por revisar no se guarda solo en el pedido (dueño, 2026-12-01).
    *Pendiente:* ~50 etiquetas reales en terreno (spec 005, T030).
  - Si la foto trae una OF distinta de la del código, no se usa: es la etiqueta de otro paquete. Lo
    ya cargado no se pisa, salvo con una foto cuya OF coincide con la del código. En el escáner en
    vivo, un cuadro cuya OF impresa difiere en más de 2 dígitos de la del código es de la caja
    vecina y su texto no cuenta; 1 o 2 son mala lectura y cuentan (dueño, 2026-12-01). Eso vale con el
    texto recortado por posición (APK 1.17.0, caja derecha); sin posición (APK anterior, etiqueta de
    costado) o en un cuadro sin código, el texto vota solo con la OF exacta impresa: las cajas
    vecinas de una guía difieren en 1 o 2 dígitos (dueño, 2026-12-02; `npm run medir:lectura`).
  - **De cerca** (terreno 2026-12-03: «acerco y sigue sin leerlo»; dueño, 2026-12-04: «haz todos los
    arreglos»; `lectura/etiqueta/de-cerca.ts`): al acercar la cámara el código sale del cuadro. Un
    cuadro sin ningún código cuenta para la etiqueta abierta si su texto la ancla (su OF impresa,
    también suelta como en la WEB y la Lion, o el nombre ya leído con su código) y la mantiene
    abierta, aunque se haya cerrado a medias. El teléfono que un cuadro vio en la zona del remitente
    (con DESTINATARIO a la vista) no vota más por esa etiqueta. La OF impresa confirma solo el bulto
    impreso, si se lee. Un número con una letra pegada no vota; un celular partido en dos renglones
    lado a lado se junta (`posicion.ts`). Con la APK 1.19.0, mientras falten el nombre o el teléfono
    la cámara enfoca el recuadro cada 4 s (`_hooks/enfoque-vivo.ts`, `EscanerVivoPlugin.enfocar`).
    Simulado («letra chica, se acerca»): completas 5,3 → 96 %, teléfonos equivocados 45 → 4 de 800.
  - Si la dirección de la etiqueta no coincide con la de la guía, no se cambia sola: se ofrece y el
    conductor elige cuál vale; la elección queda en el pedido (`direccionEtiqueta`, spec 049). No es ⚠.
  - No se extrae RUT, remitente, correo ni cuenta corriente. La foto queda como foto del paquete,
    solo en el teléfono.
- **Pago.** Se calcula en Postgres (`private.encomienda_congelar_dia()`), y `lib/encomiendas/pago.ts`
  es una copia para la vista previa. Las dos se tocan juntas y se corre `npm run test:base`. Cada
  día guarda su tarifa, así que cambiar la regla no mueve los días anteriores.
- **Rutas.** Se evalúan por cinco criterios: sacar los bultos del móvil lo más rápido posible,
  kilómetros recorridos, tiempo de ruta, porcentaje de éxito por parada y ganancia en la logística.
  - Manda el costo en plata (dueño, 2026-11-08; `generar-ruta/pesos.ts`): el
    km a $130 (bencina) y la hora al volante a $6.000. El tiempo viene en la misma matriz de ORS.
    Medido en 3 días simulados de 80 paradas: −1,5 % de tiempo y −1 % de plata, sin km de más.
  - Encima, los bultos salen antes solo si cuesta ≤ 1 % de km (y de costo) y cada metro de más los
    saca, en promedio, al menos un metro antes (dueño, 2026-11-07; `orden-paradas/descarga.ts`).
    Medido: la más corta ya descarga casi lo más rápido posible, y sin tope de km se gana ≤ 10–15 %
    por +10–15 % de km. Los bultos salen del código de barras (o se van contando por OF); sin
    escanear, cada pedido vale uno.
  - El éxito por parada no entra al costo (dueño, 2026-11-08): los horarios y los confirmados van
    en su propia propuesta, como antes.
  - La ruta es cerrada: vuelve a la central.
  - **Sin reglas de barrio ni de sector en el orden** (dueño, 2026-11-12; spec 030): «cada zona
    una sola vez» salió, y ordenar por sectores municipales se probó y se descartó. Medido con una
    ruta real de 87 paradas: sin la regla 36,7 km y 85 min; con ella 37,1 km y un salto de 2,2 km
    (no podía dejar dos paradas de pasada y volver); por sectores, +7 % de km. No se vuelven a
    proponer sin medir. Los sectores (`geo/sectores-arica.ts`) quedan para decir a cuál va cada bulto
    al escanear (pendiente).
  - No se da la vuelta en pasajes ni en calles residenciales.
  - **Ruta con rumbo** (dueño, 2026-11-12; spec 031): hacia dónde queda apuntando el auto es parte
    de la búsqueda, no una corrección posterior. La app lleva la red de calles de Arica
    (`geo/red/`, OpenStreetMap, `npm run red`) y mide ahí cada tramo saliendo de una parada hacia
    donde quedó apuntando y llegando a la otra en el sentido de su calle; la búsqueda elige el orden
    y el sentido de paso a la vez (`orden-paradas/con-rumbo*.ts`) y la línea se dibuja con la misma
    red (`geo/ruta-por-calles.ts`).
    - Reglas: calle angosta (residencial, pasaje, servicio), sin giro en U; calle ancha de doble
      sentido, con maniobra; pasaje sin salida, en reversa; calle y portón privados, solo para llegar.
      Devolverse por la abertura del bandejón de una avenida es una U y cuesta lo mismo (12 s;
      dueño, 2026-11-25, `geo/red/bandejon.ts`). Medido en el día de prueba de 80 paradas: 25 → 20
      vueltas en U, +0,9 % de km y el mismo costo.
    - **Solo la parte conexa** (terreno 2026-11-23; `geo/red/conexa.ts`): una parada se pega a una calle
      desde la que se puede volver al resto de la red con las reglas de giro (la componente fuerte
      mayor, medida por arcos). Pegada a una calle sin salida real, la línea entera la dibujaba ORS
      (con una U en cada parada) y la parada quedaba a ciegas en el orden.
    - **En un condominio, siempre por su entrada** (dueño, 2026-11-12 y 2026-12-03;
      `geo/red/entrada.ts`). Un condominio es un grupo de casas detrás de un portón. La casa está
      en uno si su dirección lo dice («depto 304», «casa B», «Condominio …»; `esDireccionDeCondominio`)
      y su calle interna está hasta 20 m más lejos que la pública, o si, sin decirlo, su calle interna
      (privada, o un pasaje interno sin nombre) queda igual de cerca que la pública. Por eso cada
      parada viaja con la dirección de su pedido (`PuntoDeEntrega`); a ORS y a Google Maps va solo el
      punto. La entrada es la salida a la calle pública con portón más cercana a la casa por dentro
      (el destinatario suele preferir la más cercana a su block); si el mapa no tiene el portón (126
      de 169 condominios), la salida más cercana. La parada queda en la calle pública de esa entrada;
      ahí apuntan «Navegar» y Google Maps (`destinoParaNavegar`), y el número de la parada queda en
      el edificio. Sin esto, una parada del 10-11 quedó en un camino de tierra detrás de su
      condominio y la ruta dio la vuelta al Centro Ecuestre (+2,2 km). Un pasaje abierto con nombre
      de calle (como Mosa) no es condominio: se para frente a la casa.
    - **La parada, en la calle que dice su dirección** (terreno 2026-12-03: «el punto y el final de
      la ruta quedaron lejos de donde realmente era»; `geo/red/nombres.ts`, `entrada.ts`). La red trae
      el nombre de cada calle (`npm run red`; con `RED_FECHA` se rehace la red de un día). Fuera de
      un condominio, la parada queda en la calle que nombra la dirección (o la que cruza, «X con Y»)
      si pasa a ≤ 60 m del punto, y Google Maps navega a ese punto de la calle; si no, la más cercana,
      como antes. Un condominio adivinado por el mapa (la dirección no lo dice) no le gana a la calle
      de la dirección, salvo que su entrada dé a ella. Medido en la red de Arica, casas a 20 m de su
      calle: a mitad de cuadra terminaban en otra calle el 20 %, junto a la esquina el 75 %; ahora, 0
      y 0,3 %.
    - Medido en la ruta real de 87 paradas: el orden de antes «creía» 36,6 km y con rumbo eran 42,1;
      el nuevo mide 41,4 km. El motor calza con ORS (mediana 0 % en metros; `red-contra-ors.test.mjs`).
    - Armar la ruta no necesita señal ni cupo, y los puntos de las paradas no salen del teléfono.
      ORS queda de respaldo: red sin bajar, punto lejos de toda calle, o «Optimizar ruta con
      OpenRouteService» en Diagnóstico. No se quita el respaldo ni se vuelve a ordenar «sin rumbo».
  - Con un solo conductor, sectorizar (k-means, HSAC) alarga la ruta entre 4 % y 20 %, y el orden
    ya está en el óptimo práctico: no proponer ALNS, Tabu ni colonias de hormigas. Lo que mejora la
    ruta es ubicar bien las direcciones.
  - Se muestra una propuesta por defecto, y hasta tres solo si difieren de verdad.
  - El conductor puede hacer la propuesta al revés («Invertir orden de ruta», spec 024). Al revés
    suele medir más (sentidos únicos): la pantalla dice cuánto, y no se vuelve a optimizar.
  - Antes de tocar la ruta: skill `rutas-ares` (qué se midió, dónde está cada cosa, cómo medir).
- **Navegación (specs 020 y 047).** Desde la 047 (dueño, 2026-11-26) **guía ARES, sin voz ni
  cartel**: repartiendo (y con «Centrar»), el mapa va desde arriba, girado al camino, con el auto
  y ~800 m de línea naranja por delante, y se acerca solo hasta la cuadra (zoom 15 a 17,
  `_mapa/camara.ts`). Los nombres de calle van encima de la línea, en negrita, casi negros y con
  borde blanco (Liberty los trae grises con halo transparente: sobre la línea no se leían; dueño,
  2026-11-27, `resaltarCalles`).
  - **Narrador** (dueño, 2026-12-02: «va sin voz la navegación, pero esto es un narrador para
    tener en mente la dirección»; APK 1.18.0): al cerrar una parada dice solo «{dirección} para
    {nombre}» de la que sigue, a 1,25 (`_hooks/frase-narrador.ts`, `lib/nativo/narrador.ts`,
    `NarradorPlugin.java`). Solo voces instaladas en el teléfono: una «por internet» sacaría la
    dirección y el nombre. Se enciende y se elige la voz en Menú → Accesibilidad. No es guía: no
    se le suman indicaciones.
  - **Al cerrar una parada** (dueño, 2026-12-02: «dopamina al conductor»), un sello que rebota
    (✓ verde, ↻ ámbar, ✕ roja) y su sonido de marimba: entregado sube, pendiente «toc-toc»,
    descartado dos notas que bajan (`sello-resultado.tsx`, `lib/comun/sonidos-parada.ts`).
  - Si el auto se sale de la línea (> 40 m en 2 lecturas), se traza otra desde él con la red propia,
    con su rumbo y sin consultas (`geo/desvio.ts`, `geo/red/desde-el-auto.ts`); vive en memoria.
  - **Terreno 2026-11-29** (dueño: «los giros no eran tan precisos», «el cálculo de la nueva ruta es
    muy lento», «debería considerar la app la posición del auto al terminar una parada»;
    `geo/rumbo-del-auto.ts`):
    - La flecha y el mapa siguen el rumbo del auto en movimiento, ajustado a la calle por la que va
      (`rumboParaMostrar`), y no la línea 45 m más adelante, que doblaba antes que el auto.
    - El desvío también se nota por el rumbo: a más de 15 m yendo hacia otro lado (> 50°), o al
      revés de la línea (> 110°). Pasarse una esquina a 30 km/h se nota a 18–35 m (antes ~53;
      medido en 307 esquinas de la red de Arica).
    - Al cambiar la parada activa, si el tramo del plan sale al revés de hacia donde quedó apuntando
      el auto al llegar (el rumbo de manejo, no el de caminar a la puerta), se traza desde el auto.
    - Desde el auto se sale siempre hacia adelante: sin la U al partir que el plan permite en una
      calle ancha (`trazarDesdeElAuto`). Más adelante, en la abertura de una avenida, la U sigue
      valiendo como en el plan (12 s).
  - El mapa de Arica (una caja fija, 98 teselas, ~2 MB) se guarda una vez al día con conexión y ruta
    (`geo/mapa-guardado/`, Cache Storage `ares-mapa-v1`); sin copia ni conexión, la ruta y las
    paradas se ven sobre fondo liso. Diagnóstico → «Descargar mapa de Arica».
  - Google Maps queda de respaldo (calle cortada, taco): los km de la parada lo abren con la
    burbuja, como en la spec 020 (un enlace aparte «Abrir en Google Maps» los repetía y salió, dueño
    2026-11-27). Cerrando desde la burbuja, Google Maps sigue a la siguiente; cerrando en ARES (ARES
    adelante: `pause`/`resume`, no `visibilityState`), la burbuja se va y sigue ARES.
  - En cada parada muestra las que quedan cerca, por si hay un pedido pendiente o una entrega
    agendada que la app no sabe (spec 023): «N cerca», al lado de «Centrar», con las pendientes a
    ≤ 300 m en línea recta, sin las 2 que siguen y hasta 3, marcadas en el mapa; «Ahora» deja una
    como la próxima. El Navigation SDK y la voz se fueron (spec 020) y no vuelven.
  - Al cerrar una parada, Google Maps arranca derecho a la siguiente: se abre limpiando su tarea,
    porque si no pregunta «¿Salir de la navegación?» y, sin respuesta, sigue a la parada cerrada
    (`GoogleMaps.java`, APK 1.6.1).
  - **Punto de paso** (dueño, 2026-11-25: «la navegación de Google Maps no es congruente con la ruta
    planeada por ARES»): con solo el destino, Google llegaba por donde quería y el auto quedaba
    apuntando al revés del plan. Ahora va también un punto de la línea de ARES ~30 m antes de la
    última esquina (`geo/punto-de-paso.ts`), y Google Maps navega con dos paradas. Sale de la línea
    guardada, sin consultas; si la línea no calza con el orden (se está re-trazando), va solo el
    destino. Con la APK 1.14.0 lo abre lo nativo con la misma limpieza de tarea; con una anterior, la
    web. Diagnóstico → «Navegar con punto de paso» lo apaga (encendido por defecto).
  - **Llamadas.** Se marcan solas (con el permiso de llamadas; sin él, el marcador) y quedan de
    fondo: con la llamada en curso vuelve adelante ARES o, desde la burbuja, Google Maps
    (`TrasLlamar.java`, dueño 2026-11-09). Desde la APK 1.15.0 vigila 9 s y vuelve a traerla cada
    vez que la pantalla de la llamada la tapa (en el V2430 aparece hasta 3 s después de marcar), y
    «desde ARES» es que ARES se ve al tocar «Llamar», no que tenga el foco (tras aceptar el permiso
    no lo tiene; dueño, 2026-11-27: «hay veces que no se llama en segundo plano»).
- **Plata.** El dueño no puede pagar sorpresas.
  - Mapbox sale entero y no se vuelve a proponer.
  - Todo servicio de pago lleva una cuota que lo deje en US$0. Google Geocoding tiene tope diario,
    y Cloud Vision está apagada en la clave (se usa ML Kit).
  - La IA de direcciones cuesta ~US$0,02 por dirección. Revisa los pedidos sin ubicar y los ⚠ de lugar
    de cada carga (solo la calle, calle repetida), hasta 100 por carga (dueño, 2026-11-16): un día con
    30 dudosas son ~US$0,60. La calle con su número no va (spec 049). Cada propuesta se confirma.
  - ORS es gratis: 500 consultas de matriz al día. Sin cupo contesta 429, o un 403 que el navegador
    ve como un corte: si ARES contesta, la app lo toma como cupo y no como «Sin conexión» (spec 024).
    La ruta sigue en línea recta con aviso. Diagnóstico cuenta las consultas del día.
- **WhatsApp.** Queda en pausa hasta que el dueño tenga el chip y el token de Meta
  (`WHATSAPP_EN_PAUSA`). Sin las variables, la app funciona sin avisos (spec 013); no se empuja
  trabajo de WhatsApp. En Meta, el orden de los botones (Sí, estaré · Mañana · Otro horario) es el
  del payload y no se cambia.
- **Direcciones en Arica.** Muchas casas no tienen numeración confiable, y hay calles que se llaman
  igual en distintos sectores de la ciudad.
  - **Plus Code primero.** Es la "dirección" que Google Maps saca de las coordenadas
    (`XXXX+XX Arica`, un cuadrado de ~14 m). Se resuelve sin red ni proveedor
    (`lib/geo/plus-code.ts`), y se guarda el código completo, que no depende de la ciudad.
  - **Una dirección exacta** (dueño, 2026-11-27, spec 049: «una dirección sirve si la calle tiene
    numeración y esta calle existe, me da lo mismo si es larga o estrecha»):
    - la calle existe y tiene el número (la puerta, o el número dentro de su cuadra que interpola
      Google) → **Ubicada**;
    - sin número → **⚠ solo la calle**, aunque la calle sea corta. No hay «Aproximada» ni regla de
      largo de calle, y no se vuelven a proponer.
    - La única ubicación sin número que vale es la esquina de «X con Y» (abajo). El Plus Code es
      Ubicada, también el corto (con su aviso de tamaño).
  - Una dirección que calza en más de un lugar se marca con ⚠ y se intenta resolver antes de armar
    la ruta. Si no se resuelve, entra con la primera dirección encontrada, sin perder el ⚠ (ver
    "Pedidos con problemas").
  - **Referencias.** Muchos pedidos traen, además de la dirección, una referencia para encontrar la
    casa: «calle X con calle Y», «frente a…», «al lado de…». La dirección real es la que lleva la
    numeración; lo demás es referencia. Para ubicar el pedido se usa solo la calle con su número
    (los buscadores y también la IA de la spec 018), y la referencia queda en el pedido para el
    conductor (en Notas, «Ref.: …»; `geocoding/referencias.ts`, spec 035).
  - **Dos calles** («LINDEROS CON NEGHME 2480»; spec 048, dueño 2026-11-27: «la gente pone de
    distintas formas la dirección»): el número puede ser de cualquiera de las dos. Se le pregunta
    a Google también por la otra con el mismo número (1 consulta más): vale la que lo tiene; si lo
    tienen las dos a más de una cuadra, ⚠ y elige el conductor; ninguna, la esquina (abajo)
    (`geocoding/dos-calles.ts`).
  - **Esquina** («LINDEROS CON NEGHME» sin número, o con un número que no tiene ninguna de las dos;
    spec 049, dueño 2026-11-27: «ponen esto para hacer referencia de una esquina»): si las dos calles
    se cruzan, la parada es el cruce, Ubicada y sin ⚠; si se cruzan en dos lugares lejanos, ⚠ y elige
    el conductor; si no se cruzan, ⚠ solo la calle. Las esquinas salen de OpenStreetMap
    (`esquinas-arica.ts`, `npm run calles`; `geocoding/esquinas.ts`), sin red ni consultas. Con
    número, la esquina vale solo si Google contestó por las dos calles: sin conexión queda Sin
    ubicar (se reintenta) y sin Google, ⚠ solo la calle, sin la esquina (dueño, 2026-11-29).
  - **Calles repetidas** («Pasaje 1», «Calle 2», también «Los Pinos»; specs 035 y 049): el nombre
    está en dos o más lugares de Arica, sin mirar el número ni si Google dio una puerta (dueño,
    2026-11-27: «Google me tira a ubicaciones erróneas»). La app lleva cada lugar de esos nombres
    (`lugares-calles.ts`, OSM) y las poblaciones del Plano de Poblaciones municipal
    (`poblaciones-arica.ts`). La población o la calle que cruza, escritas en la guía, eligen el lugar
    sin preguntar; si no, el ⚠ ofrece solo los de la zona de la ruta (mismo sector o ≤ 1 km de otro
    pedido del día), cada uno con «Pob. X · Sector». El lugar elegido sin la puerta del número queda
    con ⚠ solo la calle. Sin consultas de más a Google.
- **Proveedores de direcciones.** Cambian sin avisar, y un fixture viejo pasa en verde igual. Si las
  direcciones fallan, primero se mide con `npm run sondear` (avisando lo que gasta) y después se
  toca código.
- **APK.** Solo hace falta reinstalarla si cambia `android/`; en ese caso se sube
  `APK_VERSION_MINIMA` en Vercel. La clave de firma (`*.keystore`) no va al repo: una APK firmada
  con otra clave no se instala encima.
  - Siempre vertical (dueño, 2026-11-29; APK 1.16.0): `screenOrientation="portrait"` en
    `AndroidManifest.xml` y `orientation: "portrait"` en `src/app/manifest.ts`.
  - El `server.url` de producción en `capacitor.config.ts` y el service worker son a propósito: la
    app es Next.js con servidor y no se puede empaquetar. Las skills de Capacitor los marcan como
    error; no se quitan.
- **Base.** No se cambian nombres de tablas o columnas, ni se borran columnas, sin aprobación: el
  teléfono puede estar corriendo código anterior. El nombre de la base IndexedDB tampoco se
  cambia, porque dejaría huérfanos los datos.
- **MCP.** En stdio, stdout es el canal del protocolo; para depurar se usa `console.error`.
- **`npm audit`.** Las 5 altas de `braces` están aceptadas (solo afectan al lint). No se corre
  `npm audit fix --force`, porque baja a Next 14.

## Forma de trabajar
- Cada propuesta o cambio de estructura va con la estructura de datos (tablas de Postgres y stores
  de IndexedDB) y el diagrama del sistema, marcando dónde los docs no coinciden con el código: el
  dueño valida la arquitectura antes de aprobar.
- En cambios de diseño, mostrar primero la forma más barata en tokens que represente la idea (una
  maqueta o una comparación lado a lado), para que la confirme o la descarte.
- En cambios de código, explicar por qué se hizo lo que se hizo.
- Se implementa el gesto real del conductor en terreno (cámara en mano, de a una foto), no un atajo
  equivalente. Antes de cerrar, recorrerlo como él: qué botón, en qué orden, con la cámara o con la
  galería.
- Spec Kit: no se generan checklists. Una feature terminada se borra de `specs/` y
  su resumen pasa a `docs/HOJA-DE-RUTA.md`. El próximo número está en
  `specs/README.md`.

## Límites
- ✅ Siempre: correr la verificación que corresponde.
- ✅ Siempre: actualizar `docs/ARQUITECTURA.md` o `docs/CLASES.md` en el mismo cambio, si cambia un
  límite, una tabla, un store, un tipo o una carpeta.
- ✅ Siempre: actualizar `MEMORY.md` al terminar cada tarea.
- ⚠ Pregunta antes: commits y push. Un push a `main` publica en producción y la APK lo carga.
- ⚠ Pregunta antes: cualquier consulta a una API de pago o con cuota. Decir cuántas consultas son y
  cuánto cuestan, pedir una vez y reutilizar dentro de la corrida, y nunca usar `Infinity` como cupo.
- ⚠ Pregunta antes: dependencias o proveedores nuevos (con su costo y su tope) y cambios en el
  formato de datos.
- ⚠ Pregunta antes: migraciones contra Supabase. Hay un solo proyecto: es producción.
- ⚠ Pregunta antes: cambios en `android/`, porque obligan a recompilar y reinstalar la APK.
- ⚠ Pregunta antes: borrar archivos.
- ⚠ Pregunta antes: instalar skills de terceros. Se leen enteras antes, y se descartan si
  contradicen este archivo (`route-optimization` proponía las metaheurísticas que «Rutas» descarta).
- 🚫 Nunca: datos reales de destinatarios en el repo, ni secretos en el código o en el chat.
- 🚫 Nunca: tocar otro proyecto de la cuenta de Vercel que no sea `proyecto-ares`.
- 🚫 Nunca: crear cuentas, claves o cuotas de Google, ni cargar secretos en Vercel. Eso lo hace el
  dueño.

## Verificación
Un cambio no está terminado hasta que sus comandos salen en 0 y, si se ve en la app, se recorre.

Siempre: `npm test`, `npm run lint` y `npm run build`.

Según lo que cambió:

- **Rutas, direcciones, WhatsApp, estados de entrega, pago o privacidad:** pruebas enfocadas nuevas
  (constitución III). Las pruebas importan el `src/` real; un proveedor se sustituye reemplazando el
  `fetch` global, no el módulo, así que no gastan cuota.
- **Migración:** que sea re-ejecutable y termine en un `select` que dé todo `true`. Después,
  `npm run test:esquema` y `npm run test:base`, y actualizar `src/types/db.ts`.
- **Pago (SQL o `pago.ts`):** cambiar las dos copias y correr `npm run test:base`.
- **Store de IndexedDB:** usar la siguiente versión libre de `idb.ts`, con migración al abrir y una
  prueba de que no se pierde nada (`idb-version.test.mjs`).
- **Pantalla del conductor:** no hay pruebas de componentes de React. Se recorre a mano en el
  teléfono o a 360 px, con los escenarios del `quickstart.md` de la spec, en modo prueba (nada va a
  la base ni por WhatsApp; hay GPS simulado). En la APK: `chrome://inspect` y Menú → Diagnóstico.
  El paso a paso está en la skill `recorrer-conductor`.
- **`android/`:** build local de la APK e instalación con adb (skill `apk-local`).
- **MCP:** `pruebas/16-mcp.test.mjs`, que ya corre en `npm test`.

## Memoria
- Al empezar, lee `MEMORY.md` (raíz del repo) para conocer el estado del proyecto y las decisiones
  tomadas. Es la única memoria: no se guardan notas aparte en la memoria automática de Claude Code.
- Al terminar una tarea, actualízalo con el estado actual, las decisiones importantes (con su
  porqué) y los errores a evitar.
- Mantenlo breve (máximo ~50 líneas): resume o elimina lo que ya no aporte.
- Si algo se convierte en una regla permanente, propón moverlo a `AGENTS.md` en vez de dejarlo en
  la memoria.
- No guardes nunca datos sensibles (claves, tokens, datos de destinatarios).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
