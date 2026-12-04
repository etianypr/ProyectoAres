---
name: rutas-ares
description: Úsala siempre que vayas a modificar, revisar o proponer cambios en el armado de la ruta del día de ARES — orden de paradas, zonas, horarios, propuestas, paradas lejanas, sentido de las calles, matriz o trazado de OpenRouteService, rehacer la ruta o sumar un pedido a la ruta — y antes de opinar sobre algoritmos de ruteo (TSP, VRP, metaheurísticas, sectorizar) para este proyecto.
---

# Rutas en ARES

Ayuda a tocar la ruta sin repetir lo que ya se midió. Las reglas vienen de `AGENTS.md`
(«Rutas») y de `docs/HOJA-DE-RUTA.md`. Si este archivo y esos documentos no coinciden, valen
ellos, y hay que avisar la diferencia.

## Antes de tocar nada
1. Lee `docs/HOJA-DE-RUTA.md` → «Algoritmo de rutas: qué se midió (2026-10-29)». Lo que está
   ahí no se vuelve a proponer sin datos nuevos medidos.
2. Si el cambio toca los criterios de la ruta (km, tiempo, éxito por parada, ganancia):
   `specs/024-criterios-de-ruta/spec.md`. Pedidos con ⚠: `specs/022-…`. Paradas cercanas:
   `specs/023-…`. Lugares donde se queda mal ubicada una parada: `specs/025-…` y la 019 (T008).
3. Tipos y nombres: `docs/CLASES.md` §2 (armado de rutas).

## Lo que ya está decidido (no se «corrige»)
- **Objetivo: el costo en plata** (dueño, 2026-11-08, spec 024): km a $130 y hora al volante a
  $6.000 (`generar-ruta/pesos.ts`, `matrizDeCosto`), con el tiempo de la misma matriz de ORS. No
  cambiar los precios sin preguntar. El éxito por parada no entra al costo: los horarios van en su
  propuesta. El mejor orden por metros es un arranque más (sin él, la búsqueda variaba ±1 %).
  Encima, una pasada saca los bultos antes solo si cuesta ≤ 1 % de km y de costo, y cada
  metro de más los saca en promedio un metro antes (`descarga.ts`, spec 024): no darle más peso
  sin preguntar (sin tope, ≤ 10–15 % menos espera por +10–15 % de km). La ruta es cerrada (vuelve a la central).
- **Sin reglas de barrio ni de sector** (dueño, 2026-11-12, spec 030): «cada zona de ~900 m una sola
  vez» salió del armado (y `zonas.ts` se borró), y ordenar por sectores municipales se midió y se descartó (+7 %
  de km en una ruta real de 87 paradas). Con la regla de barrios la ruta no podía dejar dos paradas de
  pasada y volver: salto de 2,2 km. No volver a proponer zonas ni sectores para el orden sin medir
  contra una ruta real.
- **No se da la vuelta** en pasajes ni en calles residenciales (`sentido.ts`, `geo/ors/vuelta.ts`).
  Devolverse por la abertura del bandejón de una avenida cuesta como una U (12 s; dueño, 2026-11-25,
  `geo/red/bandejon.ts`): +0,9 % de km, 5 U menos de 25 y el mismo costo en el día de prueba.
- **Solo la parte conexa** (terreno 2026-11-23): las paradas se pegan a la componente fuerte mayor
  de la red, medida por ARCOS con las reglas de `giro` (`geo/red/conexa.ts`). Si la línea sale de ORS
  (Diagnóstico: «Última ruta trazada con OpenRouteService») con la red encendida, mira primero ahí.
- **Google Maps con punto de paso** (dueño, 2026-11-25): va un punto de la línea de ARES ~30 m antes
  de la última esquina (`geo/punto-de-paso.ts`), para que llegue en el sentido planeado. Si la línea
  cambia, el punto cambia: Google Maps sigue la línea guardada, no la matriz.
- **Ruta con rumbo** (dueño, 2026-11-12, spec 031): el camino normal ya no pasa por ORS ni por
  `ordenarParadas`. Las distancias salen de la red propia (`geo/red/`), de estado a estado (el sentido
  de paso por la calle de cada parada), y `buscarConRumbo` elige orden y sentido juntos. `sentido.ts`,
  la matriz y el trazado de ORS quedan como respaldo (red sin bajar, punto fuera de la red, o el
  interruptor de Diagnóstico). No volver a «ordenar y después corregir».
  - En un condominio la parada se entrega en su entrada (`geo/red/entrada.ts`), y Google Maps navega
    a ella. Lo deciden la dirección del pedido, que dice si la casa está en uno (por eso las paradas
    viajan como `PuntoDeEntrega`), y el portón del mapa, que dice por cuál salida se entra (sin
    portón, la más cercana; dueño, 2026-12-03). Si una ruta da una vuelta rara cerca de un
    condominio, mira primero ahí.
  - Las velocidades (`geo/red/tiempos.ts`) están ajustadas contra ORS: no se cambian sin correr
    `pruebas/red-contra-ors.test.mjs`. Los tiempos de maniobra (U en calle ancha 12 s, reversa 20 s,
    portón 45 s) son supuestos: los decide el dueño.
  - Los ajustes de la búsqueda (`AJUSTES`, `AJUSTES_JUGADAS`) salen de medir: tramos de hasta 12,
    10 vecinas, 0,2 % de tolerancia. Cambiarlos, solo midiendo desde varios arranques.
- **El orden ya está en el óptimo práctico** con un conductor y ~60–100 paradas: la búsqueda llega
  en 1–2 s a lo que 87.000 intentos más no mejoran. No proponer ALNS, Tabu, genéticos, colonias de
  hormigas, OR-Tools, VROOM ni sectorizar con k-means/HSAC: sectorizar alargó la ruta entre 4 % y
  20 %.
- **Lo que gana km es ubicar bien.** Dos paradas mal ubicadas subieron una ruta de 39,3 a 59,1 km.
  Si una ruta sale larga, mira primero los puntos (`lejanas.ts`, `ubicar-pedidos.ts`, geocoding)
  y después el orden.
- Una propuesta por defecto, y hasta tres solo si difieren de verdad (`estrategias.ts`).
- «Respeta horarios» nunca sale peor que la ruta anterior (`horarios.ts`, `con-horarios.ts`).
- Sin cupo de ORS (429), la ruta sigue en línea recta con aviso; nunca se cae.
- «Dejar como pendiente» manda la parada al final. Rehacer la ruta desde «Mi ubicación» ordena solo
  lo pendiente (decisión del dueño, en vez de reoptimizar solo).
- **Más rápido, la misma ruta** (spec 038). Lo que se optimiza por tiempo da el mismo orden bit a
  bit, y lo fijan `pruebas/038-orden-dorado` y `038-armado` (fixtures del código de antes):
  - el optimizador sin rumbo lee una tabla plana (`enTabla`, `costo.ts`), y el Or-opt no arma
    arreglos por jugada; `probar`/`invertir` (con rumbo) recorren por índice. Mismo orden de sumas,
    `+ 0` y `EPSILON`: si tocas `mejora.ts`, la dorada lo dice;
  - sin una ventana vigente no se calcula `orden("horarios")` (`hayVentanaVigente`); sin bloques
    la huella no lleva el cuarto de hora (`huella.ts`);
  - el GPS va a la vez que el reintento y los accesos; sin conexión, 2 sin respuesta seguidas paran
    el reintento (dueño, 2026-11-17). La revisión de accesos (`corregirAccesos`) se dejó como era:
    acelerarla (más paradas revisadas y movidas) cambió la ruta y al dueño no le gustó («va y vuelve»,
    2026-11-18). Cambiar cuántas paradas se mueven a su calle cambia la ruta: no es solo tiempo.
  - Descartado por cambiar la ruta: bajar `sinMejora`, presupuesto de tiempo, la ruta anterior
    como arranque. El Worker sigue sin probar en `next build`.

## Dónde está cada cosa
| Qué | Archivo |
|---|---|
| Armado del día en el teléfono (entrada) | `src/lib/encomiendas/local/generar-ruta/index.ts` |
| Las tres estrategias y cuáles se muestran | `generar-ruta/estrategias.ts` |
| Sectores municipales, para el escáner (no para el orden) | `src/lib/geo/sectores-arica.ts` |
| Sentido de calles y vueltas prohibidas | `generar-ruta/sentido.ts`, `src/lib/geo/ors/vuelta.ts` |
| Paradas lejanas (aviso con su costo) | `generar-ruta/lejanas.ts` |
| Reubicar pedidos sin punto y puntos pegados a carretera | `generar-ruta/ubicar-pedidos.ts` |
| Partida (central guardada) | `generar-ruta/partida.ts` |
| Orden: construcción, 2-opt/Or-opt, sacudida, exacto (Held-Karp) | `src/lib/rutas/orden-paradas/` |
| Bultos fuera antes, casi sin km de más (spec 024) | `orden-paradas/descarga.ts`, `DescargaDelDia` en `bultos.ts` |
| El costo del orden: km y tiempo en plata (spec 024) | `generar-ruta/pesos.ts`; arranque por metros en `ordenarGrupo` (`estrategias.ts`) |
| Sin cupo de ORS ≠ sin señal; consultas del día (spec 024) | `geo/ors/cliente.ts` (`ultimaFallaOrs`, `consultasOrsDeHoy`), `generar-ruta/avisos.ts` |
| Orden con horarios, sin congelar la pantalla | `orden-paradas/con-horarios.ts`, `sin-congelar.ts` |
| Hora de llegada, replanificar, sumar a la ruta | `local/planificar.ts`, `replanificar.ts`, `sumar-a-ruta.ts` |
| La red de calles propia y su motor (spec 031) | `src/lib/geo/red/` (`grafo`, `pegar`, `conexa`, `caminos`, `bandejon`, `tiempos`, `matriz-con-rumbo`, `trazado-propio`, `medir`); el dato lo genera `scripts/generar-red.mjs` |
| Punto de paso para Google Maps y vueltas en U de la línea | `src/lib/geo/punto-de-paso.ts` (`pasoHacia`), `contarVueltasEnU` en `geo/trazado.ts`; `npm run medir` las cuenta |
| Orden y sentido de paso juntos (spec 031) | `orden-paradas/con-rumbo.ts` (modelo, exacto), `con-rumbo-jugadas.ts`, `con-rumbo-busqueda.ts`, `descarga-con-rumbo.ts` |
| La red en el armado, y la puerta al trazado (spec 031) | `generar-ruta/red-del-dia.ts`, `src/lib/geo/ruta-por-calles.ts` |
| Matriz y trazado de ORS (respaldo) | `src/lib/geo/matriz.ts`, `trazado.ts`, `ors/` |

`rutas/orden-paradas/` es puro: sin red, sin IndexedDB, sin React. Mantenlo así.

## Plata y cupos
- ORS: 500 matrices al día, gratis. Toda consulta real se pide antes al dueño, diciendo cuántas;
  se reutiliza dentro de la corrida y nunca se usa `Infinity` como cupo (así se generó la cuenta de
  US$66 de Mapbox el 2026-10-29).
- La herramienta `get_route_ch` del MCP `ares-geo` también consulta ORS.
- Con la red propia, armar, invertir, sumar y rehacer no consultan nada (spec 031). `npm run red` es
  una consulta a Overpass (gratis): se avisa antes.
- La calle cercana a cada parada (`corregirAccesos`, `geo/acceso.ts`) sale de las teselas de
  OpenFreeMap (`geo/teselas.ts`, spec 019): gratis, sin clave y sin cupo. Mapbox salió entero.

## Medir un cambio
- Compara km (y minutos, si aplica) antes y después sobre **la misma matriz**: fixtures de
  `pruebas/fixtures/` o una matriz guardada, no la red. Reporta las dos cifras y la diferencia
  en %.
- Si el cambio es del orden, pruébalo también con horarios y con una parada lejana.
- Tiempos: `npm run medir` da la mediana de 5 corridas por etapa y un hash del orden, los
  sentidos y el costo, con los escenarios de 10 confirmados, 5 con bloque y «Pidió otra hora».
  Un cambio por tiempo deja los hashes iguales. En el teléfono: Diagnóstico → «Tiempos».

## Pruebas
- Siempre: `npm test`, `npm run lint`, `npm run build`.
- Cambios de rutas llevan pruebas enfocadas nuevas (constitución III). Las que ya cubren esto:
  `2-rutas`, `8-orden-paradas`, `rutas-017`, `rutas-024`, `planificar`, `replanificar`, `sumar-a-ruta`,
  `asistencia-rutas`, `15-ruteo-ch` y `ubicar-direcciones`. Para correr una sola:
  `node --import ./pruebas/registrar.mjs --test pruebas/8-orden-paradas.test.mjs`
- Un proveedor se sustituye reemplazando el `fetch` global, no el módulo (`pruebas/README.md`).
- Datos de prueba: calles reales de Arica con números y nombres inventados.

## Docs que hoy no calzan con el código
- `orden-paradas/index.ts` dice «~30 paradas/día»; hoy son ~60–100.
