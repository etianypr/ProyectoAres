---
name: direcciones-arica
description: Úsala cuando vayas a tocar, revisar o diagnosticar cómo ARES ubica la dirección de un pedido en Arica — ubicarDireccion, src/lib/geo/geocoding/ (consulta, calles-arica, nominatim, google, sugerir, completar-numero), plus-code.ts, direccion-ia/, corregir-direcciones.ts, generar-ruta/ubicar-pedidos.ts, geo/acceso.ts, geo/teselas.ts, api/geocodificar o api/direccion-ia — o cuando el dueño hable de una dirección «Sin ubicar», Plus Code, geocodificar, Nominatim, Google, una calle repetida o ambigua, referencias («con…», «frente a…»), «X con Y» (dos calles o esquina), «Corregir con IA», npm run calles o sondear, o de las specs 016, 018, 019, 022, 025, 035, 048 o 049.
---

# Direcciones en Arica

Ubicar bien cada pedido es lo que más mejora la ruta: dos paradas mal puestas la subieron de
39,3 a 59,1 km (`docs/HOJA-DE-RUTA.md`, «Algoritmo de rutas»). El orden ya está en el óptimo
práctico (skill `rutas-ares`): si una ruta sale larga, mira primero los puntos. Las reglas vienen de
`AGENTS.md` («Direcciones en Arica», «Pedidos con problemas», «Plata»). Si esta skill no coincide
con ese archivo, vale `AGENTS.md`, y hay que avisar la diferencia.

## Antes de tocar nada
1. Lee `src/lib/geo/geocoding/ubicar.ts` entero: es la cadena real (resumen abajo y detalle en
   `references/cadena.md`).
2. Lee la spec que pidió el cambio: 016 (tipeo y Google; su «calle corta» salió con la 049), 018
   (IA), 019 (sin Mapbox: Google da el número de casa), 022 (⚠ en el pedido), 025 (referencias), 035
   (calles repetidas), 048 (dos calles) o 049 (ubicación exacta: qué es un ⚠). Lo que una spec diga
   «por definir» se pregunta al dueño, no se inventa.
3. Si las direcciones «fallan» en terreno: **primero se mide, después se toca código**. Los
   proveedores cambian sin avisar y un fixture viejo pasa en verde igual (pasó con Mapbox:
   `pruebas/README.md`, «Un fixture viejo miente y nada falla»). Medir gasta: ver «Plata».
4. ¿Cambia el formato de `pedidos` (un ⚠, una referencia)? Se pregunta antes: o se limpia al leer
   (`alDia`, como la 049) o sube a la siguiente versión libre de idb (v9). Skill `base-local-idb`.

## Lo que ya está decidido (no se «corrige»)
- **Ante la duda, la app no elige** (constitución IV). `elegida: null` es la mitad del valor de
  `ubicarDireccion`: «Los Aromos» con número está en Arica y en Azapa, a 9 km; tomar el primero mandaba
  al conductor al lugar equivocado. Desde la 022 la duda con opciones entra a la ruta con la
  primera y su ⚠, que no se pierde nunca; sin ninguna opción queda «Sin ubicar» y fuera de la ruta.
- **300 m** separan «otro lugar» de «la misma puerta» (`METROS_AMBIGUEDAD`): más que una cuadra de
  Arica. Ya no hay «calle corta» (spec 049): el largo de una calle no ubica nada.
- **Una dirección exacta** (dueño, 2026-11-27, spec 049: «una dirección sirve si la calle tiene
  numeración y esta calle existe»): la calle con su número —la puerta o su cuadra interpolada— es
  `exacta` (Ubicada); sin número, `solo_calle` (⚠). **No hay «Aproximada»** ni en `TipoUbicacion`
  ni en el pedido: no se vuelve a proponer. La única ubicación sin número es la esquina de «X con Y».
- **Nunca una calle cuyo nombre no es el escrito** (016 FR-007). Un buscador puede pegar el número
  sobre cualquier calle parecida («Diego Portales 2000» → Palza Corvacho, lo hacía Mapbox). Decide
  `esLaCalleEscrita` en `aSugerenciaGoogle`, junto con que el número sea el pedido.
- **Tipeo acotado** (`coincidenciaCalle`): cada palabra que distingue tiene que estar; palabra de
  < 5 letras y números, exactos; 1 letra de corrección (2 desde 9 letras). Una palabra de 4 acepta 1
  letra solo si otras dos calzan tal cual («Jose Dlaz Gana», spec 044). Si nada calza estricto, la
  **holgada** (`coincidenciaHolgada`, `callesSimilares`, dueño 2026-11-20): un cuarto de las letras
  por palabra, 3 en total, la mitad de las palabras estrictas, nunca norte/sur/oriente/poniente;
  solo para pedirle a Google la puerta con ese número («ORIZOMBO BARBOZA» → «Orozimbo Barbosa»).
- **La calle sola de Google trae su nombre** (spec 044): `aSugerenciaGoogle` la devuelve como
  `soloCalle` si se parece a la escrita, y `completarNumeroEnCalles` pregunta con ese nombre y el número
  («alvarez» → «Francisco Alvares Romero 1204», ROOFTOP). `sugerirDirecciones` sigue dando solo puertas. «Poniente», «oriente»,
  «norte», «sur», «San» y «Santa» distinguen calles: no van a `PALABRAS_GENERICAS`.
- **La confianza sale del tipo de resultado**: Google ROOFTOP = `confianza` exacta, RANGE_INTERPOLATED =
  `confianza` aproximada (la cuadra), el centro de la calle no entra. Las dos son Ubicada (spec 049);
  la `confianza` solo la mira la IA. (Mapbox recalibró su `confidence` a «low» en 23 de 23 y ningún
  pedido entraba a la ruta: por eso nunca se decide con una cifra de confianza.)
- **La consulta no es la dirección guardada.** `normalizarConsulta` saca depto, letra, «# 12 3»,
  ceros, «, Arica»; el pedido conserva el texto entero (el depto es para tocar el timbre).
- **Plus Code primero, sin red** (`comoPlusCode` antes que cualquier proveedor). La sugerencia
  guarda el **código completo**: un código corto no significa nada sin referencia (se recupera
  contra `CENTRO_ARICA`). Siempre Ubicada (es lo que dictó el receptor); de más de 20 m, con los
  metros a la vista.
- **Google y Nominatim van en paralelo, no en cascada** (spec 019): hacen falta las dos listas
  para ver que dos lugares responden al mismo texto. Google solo con número (es el que tiene las
  puertas: «Maps es más bueno para encontrar direcciones», el dueño, 2026-11-06); OSM, las calles
  y los lugares. Lo ya preguntado a Google y a Nominatim se recuerda durante el día (spec 038,
  hasta 1000 consultas cada uno; solo respuestas, nunca un corte) y se olvida con
  `olvidarMemoriasDelDia()` (`local/olvidar-memorias.ts`): una memoria nueva va ahí.
- **Nominatim, una consulta abierta a la vez** (spec 038, su política): el turno siguiente sale
  cuando la anterior llegó o se abortó y pasaron 1,2 s desde que empezó. Lo que está en la caché
  no gasta turno; una consulta abortada antes de su turno tampoco. El campo y la carga van antes
  que el adelanto (prioridad baja) que pregunta cada línea mientras se revisa la guía (solo OSM,
  nunca Google: dueño, 2026-11-17).
- **La carga ubica de a 3** (`VENTANA`, `ubicar-carga.ts`) y procesa cada resultado en orden,
  con el mismo código. Sin respuesta de Google ni de OSM, no se completa el número (no vuelve a
  esperar a Google).
- **La IA corrige en lote** (spec 040, dueño 2026-11-18): lo que no quedó Ubicada (sin ubicar,
  solo la calle y la calle repetida; la cuadra es Ubicada desde la 049) va en una llamada de hasta `LOTE_MAXIMO`
  (15) direcciones, con los candidatos que ya tenía `ubicarDireccion` (caché del día), los nombres
  parecidos del catálogo y la zona del día (sector y cifra). Ronda 1: elige o pide buscar un texto;
  ronda 2: solo esas, con lo nuevo; no hay ronda 3. El mismo destino va una vez. Un 429 se reintenta
  una vez; un lote que no llega deja ese y los siguientes «sin señal».
- **Sin señal no es «no existe»**: `puertaEnCalle` devuelve `null` y no descarta nada. Ningún error
  de red borra ni descarta.
- **La IA no escribe coordenadas** (018): elige un candidato de ESA dirección por id (`d1c2`; uno de
  otra no sirve), su confianza nunca supera la del candidato (`interpretar`) y el conductor
  confirma cada una (nada se aplica solo). A Anthropic van las direcciones, lo que devolvieron los
  buscadores y la zona del día en sectores, sin nombre ni teléfono.
- **En pantalla** (spec 049): Ubicada sin marca, o el ⚠ en palabras —«Sin ubicar», «Calle
  repetida», «Solo la calle»— con `problemasDelPedido`. «Aproximada», `estadoUbicacion`,
  `etiquetasDelPedido` y `Pedido.aproximada` salieron (lo guardado antes lo limpia `alDia`). A la IA
  van solo los sin ubicar y los ⚠ de lugar.
- **«X con Y» es una esquina** (spec 049): sin número, o sin el número en ninguna de las dos calles,
  `dosCallesDe` + `esquinasDe` (`geocoding/esquinas.ts`, catálogo `esquinas-arica.ts` generado por
  `npm run calles`) dan el cruce sin consultas: uno → `exacta`; varios lejos → `ambigua`; ninguno →
  sigue la búsqueda (⚠ solo la calle). «Pasaje 1» no es «Calle 1» (`mismoTipo`). Con número, la
  esquina solo si Google contestó por las dos calles (`numeroRevisado` en `buscar`): sin conexión
  queda `no_encontrada` con `sinRespuesta` y sin Google, ⚠ solo la calle (dueño, 2026-11-29).
- **El catálogo de calles viaja en el código** (`calles-arica.ts`, 1.563 calles, generado): corrige
  sin red y no gasta turnos de Nominatim. No se edita a mano; A7 lo exime por `// GENERADO`.
- **De un día para otro solo se recuerda la calle** (spec 044, dueño 2026-11-20): «escrita → oficial»,
  sin número de casa (`geocoding/aprendidas.ts`, store `callesAprendidas` v8, Supabase
  `encomienda_calles_aprendidas` 0009). Se aprende al confirmar una corrección (IA o a mano) y cuando
  Google confirma la puerta; no lo ambiguo (dos calles del catálogo, «Pasaje 1»), ni una calle que no se
  parece a la escrita. Las direcciones y los puntos se borran con el día como siempre (007).
- **Ya se midió y se descartó**: Photon (0 puertas nuevas en 26) e IDE Chile (sin API)
  (`mcp/README.md`). Mapbox salió entero (019) y no se vuelve a proponer: la prueba de
  arquitectura falla si vuelve su API, su token o `mapbox-gl`.

## Dónde está cada cosa
| Qué | Archivo |
|---|---|
| La cadena: `ubicarDireccion`, `geocodificarDireccion` (solo la central: toma la mejor sin preguntar) | `src/lib/geo/geocoding/ubicar.ts` |
| Limpiar la consulta, partir calle/número, comparar nombres | `geocoding/consulta.ts` |
| Errores de lectura de la cámara («SANTIAG0», «1SLA», «N917DEPTO»; spec 044) · con el catálogo: palabra partida por el renglón, código de depto antes del número (`corregirConCatalogo`) | `geocoding/errores-lectura.ts` · `geocoding/calles.ts` |
| Catálogo: `callesParecidas` · datos generados | `geocoding/calles.ts` · `calles-arica.ts` |
| Esquinas de «X con Y»: `dosCallesDe`, `esquinasDe` · datos generados (spec 049) | `geocoding/esquinas.ts` · `esquinas-arica.ts` |
| Número en la calle oficial: `completarNumeroEnCalles`, `aplicarPuertas`, `combinarSugerencias` | `geocoding/completar-numero.ts` |
| Buscadores: `conGoogle`/`preguntarAGoogle`/`googleDirecto` · `conNominatim`/`sugerirEnOsm` · al escribir `sugerirDirecciones` (Plus Code y Google) | `geocoding/google.ts` · `nominatim.ts` · `sugerir.ts` |
| Plus Code: `resolverPlusCode`, `plusCodeDe` · en el campo: `comoPlusCode`, `esPlusCode` | `src/lib/geo/plus-code.ts` · `geocoding/codigo.ts` |
| Tipos (`TipoUbicacion`, `Confianza`, `Fuente`, `NOMBRE_FUENTE`) y `BBOX_ARICA` | `geocoding/tipos.ts`; recuadro en `geo/coordenada.ts` |
| Google en el servidor (clave `GOOGLE_MAPS_KEY`, sesión de conductor) | `src/app/api/geocodificar/route.ts` |
| IA: contrato · Claude (`server-only`) · bucle en el teléfono | `geo/direccion-ia/{contrato,servidor,cliente}.ts`, `api/direccion-ia/route.ts` |
| Proponer y aplicar (`corregirSinUbicar`, `esSegura`, `aplicarCorreccion`) | `lib/encomiendas/local/corregir-direcciones.ts` |
| Reintento al armar (`reintentarUbicar`, máx. 5) y punto pegado a carretera (`corregirAccesos`, con las calles de las teselas de OpenFreeMap) | `generar-ruta/ubicar-pedidos.ts` + `geo/acceso.ts` + `geo/teselas.ts` |
| Pantallas: campo con sugerencias · dudas · «Sin ubicar» · IA | `components/direccion/` · `_componentes/resolver-direccion.tsx`, `fila-pedido.tsx`, `corregir-ia.tsx`, `confirmar-correcciones.tsx`, `cargar-guia.tsx` |
| Calle repetida (spec 035): referencia, lugares, poblaciones del plano, filtro por la ruta | `geocoding/referencias.ts`, `lugares.ts` + `lugares-calles.ts`, `poblaciones.ts` + `poblaciones-arica.ts`, `calle-repetida.ts` |
| Catálogo y sondeo (solo leer; gastan red) | `scripts/generar-calles.mjs`, `scripts/sondear-proveedores.mjs` |

**Orden real de `ubicarDireccion`** (spec 019, sin Mapbox):
1. Plus Code → listo, sin red y sin Google.
2. `normalizarConsulta` → Google (solo con número y desde el teléfono, por `/api/geocodificar`)
   + Nominatim en paralelo.
3. Sin puerta con ese número: `completarNumeroEnCalles` arma hasta 3 calles (buscadores +
   catálogo, solo el grupo con menos letras corregidas) y le pregunta a Google «nombre oficial +
   número».
4. Todo nombre que está en `lugares-calles.ts` (genérico o propio, con o sin puerta de Google;
   spec 049): una opción por lugar con población y sector; la referencia de la guía (población o
   calle que cruza) elige; si no, `ambigua`, y `elegirConLaRuta` deja solo las de la zona de la ruta
   al terminar la carga (spec 035). El lugar elegido sin la puerta → `solo_calle` (`elegidoUnLugar`).
   Antes, `separarReferencias` deja en la consulta solo la calle con su número.
5. Clasifica: puertas a > 300 m o el mismo texto en dos lugares → `ambigua`; la calle con su número
   (puerta o cuadra) o un lugar con nombre → `exacta`; sin número → `solo_calle`; nada →
   `no_encontrada`.
6. «X con Y» (antes del paso 2 si no hay número; después, si quedó `solo_calle` o `no_encontrada`):
   la esquina, si las calles se cruzan (spec 049).

Quién la llama, qué pasa con la duda en cada pantalla y las trampas de la limpieza:
`references/cadena.md`.

## Cambios típicos
Paso a paso (referencias de la 025, ⚠ de la 022, regenerar el catálogo,
tocar la IA, sumar un proveedor) en `references/cambios.md`. Lo común a todos:
- Un cambio en la cadena se prueba con `fetch` simulado **antes** de mirarlo en pantalla, y se
  recorre con la skill `recorrer-conductor` (cargar la guía con la cámara, «Pedidos fuera de la
  ruta», «Corregir con IA»).
- Un proveedor nuevo o un host nuevo en `src/`: se pregunta antes (costo y tope), va en
  `docs/PRIVACIDAD.md` y en `PROVEEDORES` de `pruebas/arquitectura.test.mjs` (A10). Skill
  `privacidad-destinatarios`.
- Si cambia un tipo o un módulo: `docs/CLASES.md` §4 y `docs/ARQUITECTURA.md` en el mismo cambio.

## Plata y cupos
| Proveedor | Costo | Dónde vive el tope |
|---|---|---|
| Plus Code, catálogo | US$0, sin red | — |
| Nominatim | gratis; política: máx. 1 consulta/s, nada en volumen | fila en `nominatim.ts` (`MS_ENTRE_CONSULTAS_OSM` = 1,2 s): 100 direcciones son ≥ 2 min |
| Google Geocoding | 10.000 gratis al mes; un día usa ~100; decidido: ~300 al día | **en la consola de Google Cloud, no en el código**: no hay contador. La cuota la crea el dueño (019 T012, *pendiente*) |
| OpenFreeMap (mapa y calles alrededor de cada parada) | gratis, sin clave ni límite | — |
| Anthropic (IA 018, en lote desde la 040) | 1 o 2 llamadas por cada 15 direcciones (`claude-sonnet-5`, `DIRECCION_MODELO`); antes ~US$0,02 por dirección en ~3 idas | `MAX_DIRECCIONES_POR_TANDA` = 100, `LOTE_MAXIMO` = 15. Revisa lo que no quedó Ubicada: sin ubicar, solo la calle y calle repetida (specs 040 y 049) |
| Overpass (`npm run calles`) | gratis; solo recibe el recuadro | uso razonable |

- Google se pide por cada dirección con número (menos los Plus Codes), por cada «nombre oficial
  + número» de `completarNumeroEnCalles` (hasta 3), al escribir (con pausa de 600 ms) y por cada
  búsqueda de la IA. El tope diario de la consola tiene que existir antes de pasar a `main`.
- `npm run sondear`: 27 consultas a Google, 27 al buscador de ORS y 27 a Nominatim. No mide la
  cadena real. Se pregunta antes, diciendo eso.
- MCP `ares-geo`: `resolve_plus_code` y `encode_plus_code` son aritmética (libres);
  `get_route_ch` consulta ORS (se pregunta).
- Nunca un script que llame a `ubicarDireccion`, `googleDirecto` o la IA en bucle sin tope ni
  permiso, y nunca `Infinity` como cupo. Nunca crear claves ni cuotas de Google: lo hace el dueño.

## Pruebas
- Siempre: `npm test`, `npm run lint`, `npm run build`.
- Las del tema: `ubicar-direcciones`, `asistencia-direcciones`, `direccion-ia`, `12-plus-code`,
  `16-mcp` y `arquitectura` (A10). Una sola:
  `node --import ./pruebas/registrar.mjs --test pruebas/ubicar-direcciones.test.mjs`
- Proveedores: se reemplaza `globalThis.fetch`, no el módulo. Google: el doble atiende
  `/api/geocodificar` llamando a `googleDirecto(direccion, "clave-prueba")`, y
  `globalThis.window = {}` simula el teléfono (sin `window` no se pregunta a Google). Molde
  completo en `references/cambios.md`.
- La IA no usa `fetch` en las pruebas: `corregirEnLote(entradas, { zona }, { pedir, buscar })` o, en
  `corregirDirecciones`, `corregir: async (direcciones, { zona }) => resultados` (uno por dirección).
- Cada `ubicarDireccion` espera el turno real de Nominatim (~1,2 s): junta los casos. Con la
  caché del día (spec 038), una prueba que repite una consulta con otra respuesta de OSM llama a
  `olvidarConsultasNominatim()` en su `beforeEach`, como con Google.
- Tiempos: `npm run medir:direcciones` (y `-- --adelanto 15`, `-- --sin-conexion`) mide «Crear N
  pedidos» sin red y da un hash de lo ubicado y lo propuesto: un cambio por tiempo lo deja igual.
- Datos: calles reales del catálogo con números inventados (`ubicar-direcciones` usa 901–914).
  Nunca un nombre, un teléfono ni una dirección de un pedido real (skill
  `privacidad-destinatarios`).

## Pendientes
- **019 T012**: el tope diario de Google en la consola (lo crea el dueño). **T013**: el dueño
  borra `NEXT_PUBLIC_MAPBOX_TOKEN` en Vercel y anula el token en Mapbox. **T014**: día real.
- **022**: el ⚠ queda en el pedido y entra a la ruta con la primera dirección encontrada; aviso dos
  paradas antes. Hoy, `ambigua`/`solo_calle`/`no_encontrada` → sin punto → fuera de la ruta.
- **025**: la 035 ya separa la referencia (`separarReferencias`: la población de antes y «con…»,
  «esq.», «frente a…», «pob…» de después) y la deja en Notas; `SISTEMA` de la IA tiene la regla de
  la calle junto al número. Falta medir con `npm run sondear` (gasta: se pregunta).
- Día real: 016 T013 (≤ 3 a corregir) y 018 T008.

## Docs que hoy no calzan con el código
- `docs/HOJA-DE-RUTA.md` (fila 0a y «Datos nuevos», 016) y `specs/016-…/spec.md` (US3) y `plan.md`
  dicen que Google espera decisión; se conectó el 2026-10-25 (T009–T010).
- `AGENTS.md`: «Google Geocoding tiene tope diario». En el código no hay tope y el dueño aún debe
  crear la cuota en la consola (019 T012).
- La Ayuda dice «Corregir con IA»; el botón dice «Corregir la dirección con IA» / «Corregir las N
  direcciones con IA». El plan de la 018 dice «Confirmar las N que coinciden»; el botón, «Confirmar
  las N seguras».
- `ubicar.ts` («marca el punto a mano») y `pedido-form-local.tsx` («hasta que marques el punto»)
  prometen marcar en el mapa; la app no lo permite: solo pegar un Plus Code.
- `.env.example` no trae `DIRECCION_MODELO`. `nominatim.ts` dice «~30 pedidos/día» (son ~100).
