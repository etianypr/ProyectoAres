# 047 — Navegación en ARES (sin voz)

**Estado:** borrador (dueño, 2026-11-26). Rama `047-navegacion-ares`.

## Qué pidió el dueño
- «Que ARES se encargue de la navegación»: vista desde arriba del mapa, calles que se distingan y que
  se vaya acercando a medida que avanza. Sin voz ni «a la derecha / a la izquierda».
- Google Maps queda de respaldo (calle cortada, taco: ARES no sabe de tráfico). Primero se pensó un
  enlace «Abrir en Google Maps» en la hoja; el dueño lo sacó (2026-11-27): los km de la parada ya
  abren Google Maps.
- Revisión del dueño (2026-11-27): «las calles no salen tan resaltadas» y la línea tapaba el nombre
  de la calle. Los nombres van en negrita, casi negros y con borde blanco, y las calles chicas con
  el borde más oscuro.
- Probarlo en el PC y en el V2430, y dejar un artefacto con lo hecho y las pruebas para decidir si
  pasa a `main`.

## Por qué
- Google Maps no llega como planeó ARES (dueño, 2026-11-25): el punto de paso lo mitiga, pero
  siguiendo la línea de ARES el problema desaparece.
- Cuesta US$0: MapLibre + OpenFreeMap sin clave ni cuota, la línea sale de la red de calles propia
  (spec 031) y el GPS es del teléfono.

## Alcance
1. Repartiendo, guía el mapa de ARES («Centrar» lo vuelve a poner a guiar); los km de la parada
   abren Google Maps con la burbuja, como hoy.
2. Cámara desde arriba: el auto y ~800 m de línea por delante, girada al camino y acercándose sola
   (zoom 15 a 17).
3. Si el auto se sale de la línea, se traza de nuevo desde el auto con la red propia, sin consultas.
4. El mapa de Arica queda guardado en el teléfono para verse sin conexión.
5. Los nombres de las calles se leen encima de la línea naranja, resaltados.

Fuera: voz, maniobras, tráfico, `android/`, Supabase, IndexedDB y el orden de la ruta.

## Terreno 2026-11-29 (rama `arreglo-navegacion-giros`)
Lo que el dueño vio manejando y su causa:
- «Cuando tocaba girar, la aplicación tomaba que el auto estaba girando siendo que todavía no
  comenzaba a doblar»: la flecha y el mapa seguían la línea 45 m más adelante. Ahora siguen el rumbo
  del auto ajustado a la calle (`geo/rumbo-del-auto.ts`, `rumboAdelante` 10 m).
- «Cuando sales del rumbo el cálculo de la nueva ruta es muy lento»: trazar tarda ~20 ms; lo lento
  era notarlo (40 m y 2 lecturas, ~53 m pasada la esquina a 30 km/h). También por el rumbo: ~28 m.
- «Tenía que dar una vuelta y tuve que ir derecho (debería considerar la app la posición del auto al
  terminar una parada)»: el tramo del plan salía hacia donde el plan suponía, y desde el auto se
  permitía la U al partir en una calle ancha. Ahora, si el tramo sale al revés de hacia donde quedó
  apuntando el auto al llegar, se traza desde el auto, y desde el auto se sale hacia adelante.
Medido en la red de Arica (81 tramos armados, 307 esquinas con calle derecho, auto a 30 km/h que
sigue derecho): se traza de nuevo en 300, a 18–35 m de la esquina; la línea nueva sigue hacia
adelante en 290 (9 dan la U en la abertura siguiente de una avenida, como el plan; 1 era contramano
del auto armado). En la APK de prueba (CDP, GPS armado): el mapa no gira antes de la esquina, se
traza de nuevo a ~30 m, y al cerrar una parada llegando al revés del plan el mapa queda hacia la
salida desde el auto (254° y no los 68° del plan).
Pruebas: `pruebas/navegacion-giros.test.mjs` y `047-navegacion-ares.test.mjs`. Falta: manejarlo.
