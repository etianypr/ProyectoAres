# Specs: features pendientes

**Todo lo que falta desarrollar está aquí**, una carpeta por feature (`NNN-nombre/`). Lo que no
tiene carpeta no está pendiente: o está hecho (resumen en `docs/HOJA-DE-RUTA.md`) o nadie lo ha
pedido. Un *Pendiente* en `AGENTS.md` apunta a su carpeta.

- Una carpeta crece así: `spec.md` (qué y por qué; un borrador alcanza para anotarla) → `plan.md`
  (+ `research`, `data-model`, `contracts`, `quickstart`) → `tasks.md`.
- Reglas: `.specify/memory/constitution.md`. Orden: `docs/HOJA-DE-RUTA.md`.
- Spec Kit en Claude Code: `/speckit-specify` (crea la carpeta aquí), `/speckit-clarify`,
  `/speckit-plan`, `/speckit-tasks`, `/speckit-analyze` y `/speckit-implement`.

**Próximo número: 051.**

## Preparar el día real (prioridad, dueño 2026-11-09)

La tarea de ahora es dejar la app lista para probarla en un día real, sin que ninguna feature deje
tirado al conductor (`AGENTS.md`, «Ahora»). Lo que no sirve para eso está en «Después del día real».

1. **Ensayo completo** en la APK de prueba, en modo prueba y con GPS simulado (skill
   `recorrer-conductor`): un día inventado de ~60 pedidos con Plus Code, los seis pasos del flujo y
   un tramo sin señal. Se arregla lo que falle; lo que no quede firme se le muestra al dueño para
   decidir si se apaga ese día.
   - Cerrar el día: la lista de no entregados, el borrado (007) y los conteos y el pago en el panel
     del jefe (`npm run test:base`; una migración sin correr ya lo dejó en $0).
   - **Ensayo de robustez en el V2430 (2026-12-03, rama 050, sin escáneres):** 56 pedidos de punta
     a punta, matar y reabrir en cada paso, HOME, atrás, doble toque, burbuja (3/3) y memoria
     estable (310–340 MB): pasa. Arreglado: abrir en frío sin conexión mostraba «Sin conexión»
     siempre (**pide la APK 1.18.0**); sin conexión el mapa no dibujaba ni la línea. Quedan, por
     decisión del dueño:
     - Si Android le quita la vista web a ARES con Google Maps adelante, se cierra la app y la
       burbuja sin aviso (los datos quedan; se reabre a mano). Arreglo en `android/`
       (`onRenderProcessGone`), no pedido.
     - La ventanita de Google Maps tapa «No se entrega» al volver a ARES (se mueve con el dedo).
     - En «Casi listo», un Sin ubicar sin ningún lugar solo sale escribiendo otra dirección o un
       Plus Code (la ✕ y atrás no cierran): se deja así.
2. **Riesgos conocidos** que pueden dejarlo tirado:
   - **Escáner en vivo (028), ensayo 2026-11-09:** en el teléfono del conductor, con la cámara
     encendida cada redibujo de ARES espera a la GPU 1 a 5 s (con un texto que cambia cada 0,5 s:
     3 cuadros ≥ 4,9 s en 10 s; sin cámara, ninguno). Pasa con la WebView transparente u opaca, sin
     ML Kit, sin captura, solo con la vista previa, con TextureView y a 720p/15 cuadros/s: no se
     arregla ajustando el plugin. Cada etiqueta leída redibuja, así que cargar el auto puede trabarse
     en cada paquete; si el conductor toca durante una traba de más de 8 s, Android cierra ARES
     (ANR, ya pasó el 2026-11-08 escaneando). En producción, escribir la OF apaga la cámara (sin ANR)
     y apagarla traba 2 a 5 s; un teclado propio fue peor (cada tecla redibuja).
     - **Probable causa** (2026-11-11, medido en el barrido de la nómina, 029): la pantalla del día
       queda invisible detrás de la cámara (`visibility: hidden`) y se compone en cada cuadro.
       Quitándola (`display: none`, clase `camara-sola`) el barrido pasó de 154–194 a 333–358
       cuadros en 6 s, sin trabas. Además, con la foto en alta abierta los cuadros bajan a
       720×960. Falta probarlo en la 028 (decide el dueño).
     - **Aplicado en la 028** (rama `arreglo-escaner-etiquetas`, 2026-11-25, tras la prueba del
       dueño: «la cámara se congelaba a ratos», desde la segunda etiqueta): `camara-sola`, sin
       redibujar en cada cuadro, el día recargado agrupado y, con la APK 1.13.0, la foto del
       cuadro (1920×1080) y el texto girado. **Falta medirlo en el V2430** (Diagnóstico «Tiempos»:
       «Escáner: mayor pausa entre cuadros») con las 20 fotos del dueño antes de pasar a `main`.
     - El escáner de Google tampoco es una salida segura (medido el 2026-11-10): mientras está
       abierto, Android cierra ARES por memoria en 5 de 7 intentos y el código se pierde. La
       cámara del sistema («Sacar foto») no lo cerró en 2 de 2.
     - Queda solo la cámara en vivo: el escáner de Google salió por completo (dueño, 2026-12-02;
       spec 050). Sin cámara se ingresa la OF a mano.
   - **Google Maps sigue a la parada ya cerrada (020), ensayo 2026-11-09:** al cerrar una parada,
     ARES manda la siguiente y Maps pregunta «¿Salir de la navegación?»; si nadie toca, la cuenta
     regresiva elige «No». Arreglo en `GoogleMaps.java` (`FLAG_ACTIVITY_CLEAR_TASK`, verificado en
     la APK de prueba: arranca derecho a la nueva). Va en la APK 1.6.1, con las llamadas de fondo
     (`TrasLlamar.java`: con la llamada en curso vuelve ARES o, desde la burbuja, Google Maps).
   - ~~`NetworkError` al abrir~~: era `document.fonts.load` con la cara «Fallback» (Arial no existe
     en Android); arreglado en `ruta-mapa.tsx`.
   - ~~La central en la configuración no tiene el Plus Code~~: desde el 2026-11-10 lo tiene al
     comienzo y la app la ubica exacta, sin red.
   - Burbuja (020): el permiso `POST_NOTIFICATIONS`, el altavoz al llamar y si ARES vuelve adelante
     al cerrar la última parada.
   - ~~Guía: Cloud Vision antes que ML Kit~~: con la API apagada en la clave (403), `/api/texto`
     responde 503 y el teléfono deja de preguntar (2026-11-10).
   - Auditoría del 2026-11-10, pendiente para después del día real:
     - Una guía grande en una sola lectura puede pasar el tope de la IA (25 s más un reintento) y
       caer en silencio al lector del teléfono. Hay que leerla de a 1 o 2 fotos.
     - No hay «Volver a ubicar» para los «Sin ubicar» cuando la guía se cargó sin señal.
     - Armar con unas 100 paradas tarda cerca de 1 minuto y no se puede cancelar.
     - Con el escáner en vivo, la OF escrita a mano suma un bulto si su etiqueta vuelve a la
       cámara.
   - Textos con consejos obvios, por decidir (dueño): «¿Qué hacemos con esta parada?», «Conviene
     llamarlo(s)», «Devuélvelos a Starken. Revisa…» y «…: revisa la dirección».
3. **Le toca al dueño:**
   - Instalar la APK 1.6.1 con el día cerrado y probar una llamada desde ARES y otra desde la
     burbuja (se marca sola y vuelve ARES o Google Maps).
   - Vercel: `APK_VERSION_MINIMA=1.6.1` y `APK_URL` de la 1.6.1; borrar `LECTURA_MODELO` y
     `NEXT_PUBLIC_MAPBOX_TOKEN` (y anular el token de Mapbox).
   - ~~Panel → Configuración: la dirección de la central, con el Plus Code al comienzo~~: lo tiene
     desde el 2026-11-10.
   - Panel → Encomiendas → «Configurar la regla de pago»: la tabla está vacía y el pago sale
     «Sin regla». Al guardarla se valoran los días ya cerrados.
   - Supabase Auth: Site URL y redirect.
   - El chip en el teléfono, para probar las llamadas (015, T019).
4. **La víspera:**
   - Despertar Supabase si está pausado (~5 min).
   - Publicar con el día cerrado y la cola enviada.
   - Usar la APK de producción (`cl.dashund.ares` 1.6.0), no la de prueba.
5. **El día real:** cada feature anota su resultado en su `tasks.md`; las que pasan se cierran
   (carpeta borrada, resumen en `docs/HOJA-DE-RUTA.md`).

## Índice

Estados: borrador → definida → en curso → hecha (falta día real) · postergada.

### Entran al día real

| Paso | Feature | Qué | Estado | Rama | Tareas | Para el día real |
|---|---|---|---|---|---|---|
| 1 y 4 | [005](005-carga-rapida-pedidos/spec.md) carga rápida | guía → ruta → escaneo de etiqueta | en curso (falta terreno) | — | 32/34 | ≥ 50 etiquetas reales (T030; mide también la 021 y la 028: linterna, ⚠, modo avión, sin cámara) y quickstart (T031) |
| 1 | [029](029-barrido-nomina/spec.md) barrer la nómina | «Cargar la guía» → «Barrer la nómina»: la cámara en vivo lee la OF y la dirección de cada encargo de la nómina de reparto, la OF dígito por dígito | hecha (falta día real) | — (en `main` desde 2026-11-11) | — | APK 1.7.0 (tag y `APK_VERSION_MINIMA`); barrer una nómina real contra el papel |
| 1 | [034](034-barrido-sin-saltos/spec.md) barrer sin saltos | al barrer la nómina lo leído queda en verde, arriba se ve lo que falta confirmar, la lectura cuenta también los encargos que entran cortados al cuadro (el celular y la boleta se mueven), bota el ruido y se guarda para seguirla si el celular se bloquea | en `main` desde 2026-11-16 (medida con una nómina real: 15 de 15); falta la prueba en terreno | — | — | probar el guardado y la velocidad de los cuadros (`spec.md`, «Falta»); toca `android/`: APK 1.9.0 (`apk-v1.9.0`) |
| 1 | [036](036-nomina-completa/spec.md) nómina completa | escanear la nómina más rápido (decidir con cada cuadro y 30× más barato), los bultos de cada OF contra el TOTAL BULTOS de la boleta (y al pedido), lo que falta confirmar vence a los 5 min, y una flecha sobre la cámara a lo que quedó atrás (huecos, fantasmas y dos cuadros a la vez, con interruptor) | en curso | `036-nomina-completa` | — | probar en el V2430 con la nómina real (`spec.md`, «Falta»); toca `android/`: APK 1.10.0 |
| 1 | [037](037-corregir-lejanas/spec.md) corregir lejanas | editar una dirección lejana o sin ubicar desde la ruta propuesta, con una franja que recuerda cuál falta y «Recalcular ruta» manual | en `main` desde 2026-11-18; falta la prueba en terreno | — | — | recorrer a 360 px con una dirección lejana (`spec.md`, «Verificación») |
| 1 y 3 | [038](038-tiempos/spec.md) tiempos | ubicar la guía, corregir con IA y optimizar la ruta más rápido, con los mismos resultados | en `main` desde 2026-11-18 (mismos resultados, medido en el PC); falta medir en el teléfono | — | — | comparar «Tiempos» de Diagnóstico con la línea base (`spec.md`) |
| 1 y 4 | [039](039-nomina-ocho-cero/spec.md) el 8 que se lee 0 | al escanear la nómina, un «8» leído «0» se corrige con el rango del escaneo y los votos; al escanear la etiqueta, el código de barras corrige la OF del pedido | en `main` desde 2026-11-18; falta la prueba en terreno | — | — | escanear una nómina real y comparar con el papel (`spec.md`) |
| 1 | [040](040-ia-en-lote/spec.md) IA en lote | la IA revisa de una vez todas las direcciones que no quedaron exactas (también la calle repetida), con la lista y sus candidatos en vez de una conversación por dirección; en pantalla, Ubicada, Sin ubicar o el ⚠ de lugar («Aproximada» salió con la 049) | en `main` desde 2026-11-19 (1109 pruebas, build); falta una guía real | — | — | probar con una guía real (gasta en la IA; se pregunta) |
| 1 | [041](041-acabado-conductor/spec.md) acabado del conductor | la app del conductor con un sistema: botones, superficies, capas y radios con nombre, grises y sombras cálidos, letra mínima de 12 px, mono solo en OF/km/horas, marcador plano y ruta propuesta deslizable; sin tocar lógica | en `main` desde 2026-11-19 (fases 1 a 3; recorrida en Chrome a 360 px) | — | — | cámara en vivo, barrido y burbuja en la APK |
| 2 | [042](042-acabado-panel/spec.md) acabado del panel | el panel del jefe con el mismo sistema que la app del conductor (041): fuentes, tokens, primitivas, cabeceras, tablas y estados vacíos; solo lo visual | en `main` desde 2026-11-19 (variante A · fría; publicada sin recorrer, a pedido del dueño) | — | 041 | recorrer el panel con la cuenta del jefe |
| 2 | [043](043-panel-segunda-pasada/spec.md) segunda pasada del panel | lo que quedó de la auditoría del panel: diálogos hechos a mano a `Dialogo`, botones con `buttonClass`; solo lo visual | en `main` desde 2026-11-19 (sin recorrer, a pedido del dueño) | — | 042 | recorrer con la cuenta del jefe (eliminar conductor, agregar día) |
| 1 | [044](044-errores-de-lectura/spec.md) errores de lectura | la nómina leída con «0» por «O», «1» por «I», el depto sin «depto», basura tras «ARICA», la palabra partida por el renglón y la letra cambiada en palabra corta ya no van a la IA: se limpian antes de buscar (16 de las 18 correcciones del ensayo del 2026-11-19) | en `main` desde 2026-11-20 (1123 pruebas, lint, build; las 72 del ensayo, sin red); falta la prueba en terreno. Desde el 2026-11-20 también en `main`: holgada, calle de Google y **calles aprendidas** (migración 0009, idb v8) | — | — | escanear de nuevo una nómina en el V2430 y comparar IA, «Confirmar» y tiempos con el ensayo (`spec.md`) |
| 1 | [045](045-lista-flete/spec.md) lista de Starken | «Escanear nómina» lee también la lista de la app de Starken en el teléfono («Lista de Ordenes de Flete»): OF y dirección de cada tarjeta, sin el nombre ni el número del conductor; la boleta y la lista en un mismo escaneo | en `main` desde 2026-11-20 (1131 pruebas, la dorada de la boleta idéntica, lint, build; 14 OF de la lista real en Diagnóstico); falta la lista entera | — | 044 | barrer la lista real en el V2430 (`spec.md`); el «por pagar» por color (PxP/COD verde) va en la APK 1.11.0 |
| 5 | [046](046-burbuja-siguientes/spec.md) burbuja y tarjeta de la parada | la burbuja llama a las 3 paradas que siguen («Siguientes paradas», solo burbuja); la parada con la dirección arriba, el nombre, la foto del paquete, OF y el pago (POR PAGAR amarillo, PAGADO verde) en la burbuja y en la pestaña | en `main` desde 2026-11-20 (1158 pruebas, lint, build; probada por el dueño en «ARES prueba») | — | 044 | instalar la APK 1.11.0 y subir `APK_VERSION_MINIMA`; recorrerla en un día real |
| 5 | [047](047-navegacion-ares/spec.md) navegación en ARES | ARES guía repartiendo: vista desde arriba que se acerca sola, la línea se traza de nuevo desde el auto si se sale, el mapa de Arica sin conexión y los nombres de calle resaltados sobre la línea; los km de la parada siguen abriendo Google Maps | en curso (probada en el V2430, falta la decisión del dueño) | `047-navegacion-ares` | — | revisar el artefacto y decidir si pasa a `main`; probarla manejando |
| 1 | [048](048-dos-calles/spec.md) dos calles en la dirección | «X con Y 2480»: vale la calle que tiene ese número (Google); si son las dos, elige el conductor; la IA lo sabe | en curso (1213 pruebas, sin gasto) | `048-dos-calles` | — | probar con una guía real (gasta 1 consulta de Google por dirección con dos calles) |
| 1 y 4 | [049](049-ubicacion-exacta/spec.md) ubicación exacta | ⚠ solo cuando hay algo que decidir: la calle con su número es Ubicada (sin «Aproximada» ni calle corta), «X con Y» sin número va a la esquina, la calle repetida pregunta siempre; la etiqueta con otra dirección y el paquete fuera de la guía dejan de ser ⚠ | en `main` desde 2026-11-30 (1250 pruebas, lint, build; recorrida en la APK de prueba 1.16.0; APK 1.16.0 siempre vertical); falta día real | — | 035, 040, 048 | la oferta con una etiqueta real (escáner en vivo) y una guía real; el dueño diseña cuándo sale esa oferta |
| todos | [050](050-rediseno-conductor/spec.md) rediseño del conductor | la app del conductor igual al diseño del dueño (canvas, copiado en `diseno/`): hoja de tres alturas, cabecera blanca, número de parada, fichas sólidas, tarjetas; Cargar guía resuelve todos los lugares en duda antes de seguir | en `main` desde 2026-12-03 (aprobado por el dueño para la prueba en terreno; 1368 pruebas, lint, build; APK 1.18.0); falta terreno | — | — | prueba en terreno con la APK 1.18.0 (escáner en vivo frente a etiquetas reales, ✎ del nombre, Cargar guía); P10; la burbuja (P9) toca `android/` |
| 1 | [035](035-calles-repetidas/spec.md) calles repetidas | «Pasaje 1» en muchos lugares: la población o la calle que cruza, escritas en la guía, eligen el lugar de inmediato; si no, cada opción con su población y sector, solo las de la zona de la ruta | en `main` desde 2026-11-16 (probada en modo prueba); falta la prueba en terreno | — | 025 | probar con una guía real |
| 1 | [016](016-ubicar-direcciones/spec.md) ubicar direcciones | tipeo de la guía (las calles cortas sin numerar salieron con la 049: son ⚠ solo la calle) | en curso (Google conectado) | — | 11/13 | ≤ 3 direcciones a corregir en un día real (T013) |
| 1 | [018](018-corregir-direcciones-ia/spec.md) corregir direcciones con IA | las «Sin ubicar» se corrigen con los buscadores y el catálogo de calles; lápiz en cada propuesta (2026-11-11) | hecha (falta día real) | — | 10/11 | una guía real (T008); abierto: una «segura» con la calle en dos lugares (SC-002); los ⚠ calle repetida ya le llegan (spec 040) |
| 2 y 5 | [022](022-pedidos-con-problemas/spec.md) pedidos con ⚠ | el ⚠ queda en el pedido (`Pedido.problemas`), la dirección en duda entra a la ruta con su primera opción y se avisa dos paradas antes; la OF de otro largo deja de ser ⚠ | hecha (falta día real) | — | 11/12 | la línea de la burbuja y un día real en la APK (T012) |
| 3 | [019](019-sin-mapbox/spec.md) sin Mapbox | ORS, MapLibre y OpenFreeMap (Liberty); Google da el número de casa | hecha (falta día real) | — | 13/16 | el dueño borra el token de Mapbox en Vercel (T013); día real (T014). Google sin tope, decisión del dueño (T012) |
| 3 | [024](024-criterios-de-ruta/spec.md) criterios de ruta | bultos fuera antes (≤ 1 % de km), «Invertir orden de ruta», el orden cobra km ($130) y tiempo ($6.000/h) y el cupo de ORS no es «Sin señal» | hecha (falta día real) | — (en `main` desde 2026-11-09) | 13/14 | medido en el teléfono (2026-11-09, 53 paradas): armar 20,3 s (antes 15 s), 1 matriz + 32 trazados; invertir +2,4 km y 12 trazados, volver 0 (T009 ok). el dueño acepta los 20 s (T013). Después del día real: T006, éxito por parada y ganancia |
| 3 | [030](030-ruta-por-sectores/spec.md) orden sin regla de barrios | el orden ya no cobra por cambiar de barrio («cada zona una sola vez» sale); ordenar por sectores municipales se midió y se descartó; los sectores quedan como dato para el escáner | hecha (falta día real) | — (en `main` desde 2026-11-12) | — | decir el sector del bulto al escanear (pendiente, pedido del dueño) |
| 3 | [031](031-ruta-con-rumbo/spec.md) ruta con rumbo | la red de calles de Arica dentro de la app: las distancias saben hacia dónde apunta el auto, la búsqueda elige orden y sentido, la línea se dibuja sin ORS (queda de respaldo) y en un condominio se entra por su entrada | hecha (falta día real) | — (en `main` desde 2026-11-12) | — | medido en el V2430: armar 87 paradas en 6,7 s sin ORS y «Navegar» a la entrada; falta modo avión, el interruptor de ORS, «Sumar a la ruta» y el día real (`quickstart.md`) |
| 3 | [017](017-listo-para-terreno/spec.md) listo para terreno | errores del flujo, rutas por calle y con horarios | en curso | — | 25/27 | prueba en terreno (T051) |
| 4 | [003](003-referencia-paquete/spec.md) OF y referencia del paquete | OF y descripción en cada parada, búsqueda por OF | hecha (falta día real) | — | 15/16 | foto con la cámara y SC-001 en terreno (T016) |
| todos | [027](027-hoja-por-paso/spec.md) la hoja paso por paso | la cabecera de la hoja dice el paso del día que toca y adentro va solo lo de ese paso | hecha (falta día real) | — | 15/16 | escáner, «Salir a repartir» y volver de Google Maps en la APK (T016) |
| 5 | [020](020-burbuja-google-maps/spec.md) burbuja de Google Maps | la ruta en ARES, la guía en Google Maps con la burbuja encima; diseño B (2026-11-12, APK 1.8.0) | hecha (falta día real) | — | 16/20 | instalar la 1.8.0 y recorrer con Google Maps (T020); quickstart en el teléfono (T018; ensayo 2026-11-09: navegar, burbuja y entregar desde ella bien; Maps a la parada siguiente, en la APK 1.6.1); día real (T019): 8 de cada 10 paradas sin volver a ARES |
| 5 | [015](015-app-android/spec.md) app Android (APK) | llamar con un toque, abrir sin señal, pantalla encendida, escáner | en curso | — | 27/30 | llamadas con chip (T019) y quickstart en el teléfono del conductor (T013, T030) |
| 5 | [023](023-paradas-cercanas/spec.md) paradas cercanas | «N cerca» al lado de «Centrar»: hasta 3 pendientes a ≤ 300 m, marcadas en el mapa; «Ahora» deja una como la próxima | hecha (falta día real) | — (en `main` desde 2026-11-09) | — | día real |
| 1–6 | [033](033-huecos-terreno/spec.md) huecos de terreno | los casos que la app no cubría en la prueba de terreno (guía, ruta, recorrer, cerrar, login) y «Cargar la guía» simple | hecha (en `main` desde 2026-11-14) | — | — | recorrer en el V2430 lo que solo existe en la APK (foto de la guía, nómina, cámara en vivo, burbuja); «Ya avisé» y el texto «Solo el código» (preguntar al dueño) |

### Después del día real (postergadas, dueño 2026-11-09)

No se empiezan ni se retoman sin que el dueño lo pida. Un detalle nuevo que no afecta el día real
se anota aquí.

| Feature | Qué | Estado | Tareas | Lo que falta |
|---|---|---|---|---|
| [032](032-tiempo-esperado/spec.md) tiempo esperado | la propuesta informa el tiempo de la jornada (manejo + entregas + hora de término), un contador corre desde «Salir a repartir» y al cerrar el día se compara lo esperado con lo real | borrador (anotada 2026-11-12) | — | minutos reales por entrega (hoy 4), dónde va el contador y si el jefe recibe los tiempos |
| [025](025-referencias-en-direcciones/spec.md) referencias en direcciones | se ubica por la calle con número; «con…», «frente a…» quedan para el conductor | postergada (borrador) | — | dónde se guarda la referencia. El día real dirá cuántas direcciones con «con…» se ubican mal |
| [026](026-guardado-persistente/spec.md) guardado persistente | pedir que el teléfono no borre IndexedDB (el día y la `cola`) por falta de espacio | postergada (borrador) | — | medir en la APK si la WebView desaloja y si `persist()` responde |
| [002](002-reestructuracion-codigo/spec.md) reestructuración | `lib/` por dominio, archivos chicos, nombres del glosario | postergada (en curso) | 45/51 | partir `pedido-form-local` (T042; antes, si el ensayo obliga a tocarlo); quickstart (T047); tablas `encomienda_*` (T049–T051, con aprobación) |
| [007](007-cumplimiento-datos/spec.md) cumplimiento | borrado diario, no entregados, modo piloto/oficial | postergada (MVP hecho) | 13/20 | el MVP entra al día real (paso 6); falta modo piloto/oficial (P3) y plantillas (con la 004) |
| [006](006-indicadores-negocio/spec.md) indicadores | entregas sobre asignado, contactados, rendimiento, margen, bono | postergada (hecha, falta quickstart) | 14/15 | quickstart (T015) |
| [004](004-menos-visitas-fallidas/spec.md) menos visitas fallidas | WhatsApp propio, «voy llegando»; el aviso pide confirmar la dirección | en curso (rama `004-menos-visitas-fallidas`, reserva la 0008) | 9/14 | correr la 0008, Meta (dueño) y recorrer a 360 px |
| [014](014-horario-conveniente/spec.md) ¿conviene ir al pedido con horario? | al tocarle el turno, ir, dejar para después o descartar | postergada (fase WhatsApp, borrador) | — | — |

Detalles anotados para después: `allowBackup="true"` (toca `android/`; skill
`privacidad-destinatarios`), falta `/favicon.ico`, y en modo prueba «Salir y borrar» no vacía
`dias` ni apaga la IA ni Google. De la revisión de la 049 (2026-11-29), de antes:
- un lugar con nombre de OpenStreetMap sin número (un barrio) cuenta como Ubicada
  (`nominatim.ts`, `confianza`); medirlo gasta consultas (`npm run sondear`);
- «Pasaje 1 1460» (dos números seguidos) no se le pregunta a Google (`partirCalleYNumero`).

Del ensayo de robustez en el V2430 (2026-12-03): «Listo» reabierto queda vacío (sin el resumen
de la carga); la burbuja escribe el Plus Code en minúsculas («Gp7c+jmh Arica»).

**Hechas:** 001 (asistencia de ruta), 008 a 013, 021 y 028. Lo que decidieron está en `docs/` (resumen en
`docs/HOJA-DE-RUTA.md`, modelo en `docs/CLASES.md`, WhatsApp en `docs/WHATSAPP.md`). Sus carpetas se
borraron y siguen en el historial de git.

## Cómo se trabaja: una rama por feature

1. **Anotar en `main`.** Se crea la carpeta `NNN-nombre/` con su `spec.md` (un borrador alcanza),
   se agrega su fila aquí y se sube el «Próximo número». Así el número queda reservado y dos ramas
   no toman el mismo.
2. **Empezar.** La rama sale de `main` y se llama igual que la carpeta. Su primer commit pone aquí
   estado «en curso» y el nombre de la rama.
   ```powershell
   git switch main; git pull
   git switch -c NNN-nombre
   ```
3. **Trabajar en la rama:**
   - En la rama se tocan la carpeta de la feature, el código y **solo la fila de la feature** en
     este índice (estado, tareas, lo que falta). Las demás filas no se tocan desde la rama.
   - **Nada de código directo en `main`**, tampoco un arreglo chico: va en su rama (o en una
     `arreglo-nombre`) y pasa por el preview.
   - Para traer lo nuevo de `main`: `git merge main`.
   - Cada push publica un preview en Vercel.
   - Spec Kit busca la feature activa en `.specify/feature.json`, un archivo local que no se versiona.
     `/speckit-specify` lo escribe; si se retoma otra feature, se cambia a mano
     (`{ "feature_directory": "specs/NNN-nombre" }`).
4. **Terminar.** Se corre la verificación de `AGENTS.md`, el dueño aprueba y se une a `main`, siempre
   con commit de merge (nunca fast-forward):
   ```powershell
   git switch main; git pull
   git merge --no-ff NNN-nombre -m "Merge NNN-nombre: <qué trae>"
   git push
   git branch -d NNN-nombre; git push origin --delete NNN-nombre
   ```
   Un push a `main` publica en producción: hacerlo con el día cerrado y la cola enviada. Si la
   feature terminó del todo, antes del merge, en la rama, se borra la carpeta, se escribe su resumen
   en `docs/HOJA-DE-RUTA.md` y se quita su fila de aquí; si queda «falta día real», la fila sigue
   con «en `main` desde <fecha>». La rama se borra igual: lo que falte se hace en una rama nueva.
5. **Varias a la vez.** Cada una va en su rama. Lo que se comparte se reserva primero aquí, en
   `main`, anotándolo en la fila de la feature (por ejemplo «usa idb v6» o «migración 0008»): ver
   «Reglas compartidas».

Commits y push: se pregunta antes (`AGENTS.md`, «Límites»).

**Volver atrás una feature.** Cada una entra a `main` con su propio merge (`git merge --no-ff`),
así que se puede deshacer entera sin tocar las demás: `git revert -m 1 <commit del merge>`
(`git log --merges --oneline` los lista). Si cambió `android/`, deshacerla también pide una APK.

## Reglas compartidas entre features

- **Base local (IndexedDB):** cada feature que agrega un store sube a la **siguiente versión libre**
  de `idb.ts` (hoy v8, la libre es la v9). Si el store tiene datos de destinatarios, se registra en
  `STORES_DEL_DIA` (lo borra el cierre del día, spec 007).
- **Migraciones SQL:** cada una toma el **siguiente número libre** de `supabase/migrations/` (hoy
  0010; la 0008 la reserva la 004 y la 0009 es de la 044).
- **Reserva entre ramas:** la versión de `idb.ts` y el número de migración se anotan en la fila de la
  feature, en `main`, antes de usarlos. La siguiente rama toma el número que sigue.
- **Rutas de archivos:** las tareas asumen la estructura de la 002 (Fases 1–2 + US1).
- **Cruces:**
  - OF y referencia del paquete → 003.
  - Borrado y lista «No entregados» → 007.
  - Teléfono del receptor → 005 (lo usa la 004).
  - Asignados del día → 005 (lo usa la 006).
  - Etiqueta leída en el teléfono y escáner en vivo → 021 y 028, hechas (resumen en
    `docs/HOJA-DE-RUTA.md`).
