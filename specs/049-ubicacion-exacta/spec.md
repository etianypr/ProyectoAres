# 049 — Ubicación exacta: ⚠ solo cuando hay algo que decidir

**Estado:** en curso (dueño, 2026-11-27). Rama `049-ubicacion-exacta`: hecha en código y docs, 1245
pruebas, lint y build. Recorrida en la APK de prueba del V2430 (2026-11-28, guía pegada sin Google
ni IA): esquina Ubicada sin ⚠, «Calle repetida» y «Solo la calle» con sus opciones, el ⚠ en la ruta
y dos paradas antes, fuera de guía sin ⚠, cierre del día. Revisada a fondo (2026-11-29): la esquina
sin respuesta de Google, la etiqueta con la zona del día, la oferta del escáner en vivo de a un toque,
sin «Dudosa» y los docs al día; recorrida otra vez en la APK de prueba 1.16.0 (esquina sin conexión
y sin Google, la oferta en el formulario y en el escáner en vivo, el doble toque). Lleva además la app
siempre vertical (dueño, 2026-11-29): **APK 1.16.0** (`AndroidManifest.xml`). Falta: la oferta con
una etiqueta real (escáner en vivo), una guía real, y publicar la APK 1.16.0 firmada.

## Qué pidió el dueño
Revisó cada ⚠ en un documento (artefacto «Pedidos en precaución») y pidió «que se conserve la visión
que tengo de la aplicación y se reduzcan las alucinaciones»: la app no inventa puntos ni le cree a
Google el lugar de una calle repetida.

- **Una dirección sirve si la calle existe y tiene el número** («me da lo mismo si es larga o
  estrecha»). La puerta o el número dentro de su cuadra (Google lo interpola) → Ubicada. Sin número
  → ⚠ solo la calle. Sale la regla de la calle corta (≤ 300 m entraba sin número).
- **Sale «Aproximada»** («a mí me sirven las calles que sean certeras con número… la única que
  podría ser así es cuando ponemos una esquina»). La IA ya no revisa lo que quedó en la cuadra.
- **«X con Y»:** la gente lo escribe para nombrar una esquina. Si no hay número (o ninguna de las
  dos calles tiene el número escrito) y las calles se cruzan, la parada es la esquina, Ubicada y
  sin ⚠. Si no se cruzan, ⚠ solo la calle. Las esquinas salen de OpenStreetMap
  (`esquinas-arica.ts`, `npm run calles`), sin red ni cuota. Con número, la esquina vale solo si
  Google contestó por las dos calles: sin conexión queda Sin ubicar (se reintenta) y sin Google,
  ⚠ solo la calle sin la esquina (dueño, 2026-11-29, tras la revisión).
- **Calle repetida = el nombre en 2 o más lugares de Arica, sin mirar el número** («2 días y
  Google me tira a ubicaciones erróneas»): también las calles con nombre propio. La guía (población
  o calle que cruza) o la zona del día eligen el lugar; si el lugar elegido no tiene la puerta, ⚠
  solo la calle.
- **Etiqueta con otra dirección deja de ser ⚠:** se ofrece al escanear («Usar dirección de la
  etiqueta» / «Mantener la de la guía») y la decisión se guarda en el pedido
  (`Pedido.direccionEtiqueta`); no suma en «Por resolver» ni avisa dos paradas antes. Pendiente: el
  diseño de cuándo sale y su mensaje.
- **Fuera de la guía deja de ser ⚠:** «Agregar como pedido» crea un pedido como cualquier otro.

Quedan como ⚠: sin ubicar, calle repetida, solo la calle, parada lejana y horario.

## Por defecto (avisado al dueño)
- El Plus Code corto (cubre media cuadra o más) queda Ubicada con su aviso de tamaño: es lo que
  dictó el receptor.
- «X con Y 2480» con el número en las dos calles, lejos entre sí, sigue con ⚠ (spec 048).

## Dónde quedó
- `geocoding/ubicar.ts` (sin calle corta ni «aproximada»; calle repetida siempre), `esquinas.ts` +
  `esquinas-arica.ts` (generado, 93 KB, carga diferida), `referencias.ts` (`elegidoUnLugar`).
- `encomiendas/problemas.ts` (cuatro ⚠ guardados), `Pedido.direccionEtiqueta`, `alDia` limpia lo
  guardado antes (sin subir la versión de IndexedDB), `mantenerDireccionDeGuia`.
- Pantallas: `otra-direccion-etiqueta.tsx` (la oferta, sin ⚠), escáneres con «Mantener la de la guía»
  guardado, listas con «Calle repetida» / «Solo la calle».

## Verificación
`npm test`, `npm run lint`, `npm run build`; pruebas en `pruebas/049-ubicacion-exacta.test.mjs`;
recorrido a 360 px en modo prueba. El escáner en vivo, en la APK.
