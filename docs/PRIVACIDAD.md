# Privacidad y cumplimiento (Ley 21.719)

Registro de tratamiento. No reemplaza revisión legal. Regla: constitución, principio V.

**Fase actual: desarrollo y piloto.** Lo pendiente de §6 no frena el desarrollo; se cierra
antes del lanzamiento oficial. Desde ya rigen: borrado diario, mínimos campos, nada de
destinatarios en el servidor. *Riesgo aceptado por el negocio*: piloto con datos reales
antes de las autorizaciones (el contrato con Starken aplica desde ya; la ley desde el
1-dic-2026).

## 1. Roles

| Datos de | Responsable | El negocio es |
|---|---|---|
| Destinatarios (nombre, teléfono, dirección, OF) | Starken | **Encargado** (art. 15 bis): solo por cuenta de Starken y para repartir |
| Conductores y usuarios del panel | El negocio | Responsable |

## 2. Datos de destinatarios

| Dato | Dónde | Hasta |
|---|---|---|
| OF, destino, nombre, teléfono, por pagar, monto | teléfono | cierre del día |
| Descripción y foto del paquete, ruta | teléfono | cierre del día |
| Ruta propuesta sin aceptar (paradas como id y punto, trazado y avisos; store `propuestas`) | teléfono | al usarla o descartarla, y al cierre del día |
| Guía leída sin crear los pedidos (OF, destino, bultos y teléfono anotado, y los votos del barrido de la nómina en curso: OF, direcciones y bultos, sin nombres; store `borradoresGuia`, v7) | teléfono | al crear los pedidos o descartar lo leído, y al cierre del día |
| Corrección de la IA sin confirmar (`Pedido.propuestaIA`: dirección y punto propuestos) | teléfono | al confirmarla o cambiar la dirección, y al cierre del día con el pedido |
| Dirección de la etiqueta distinta de la guía (`Pedido.direccionEtiqueta`, spec 049: la dirección leída y si se mantuvo la de la guía) | teléfono | al usarla o cambiar la dirección, y al cierre del día con el pedido |
| Cuadros del escáner en vivo (spec 028, APK 1.6.0): la etiqueta en cámara y su texto | memoria del teléfono, mientras está abierto; la captura en alta queda como foto del paquete | se olvidan al pasar a la siguiente; la foto, con el día |
| Cuadros al barrer la nómina («Cargar la guía» → «Barrer la nómina», 2026-11-11): la nómina en cámara, con el nombre del destinatario | memoria del teléfono, mientras está abierto; solo la OF, la dirección y los bultos pasan a las líneas de la guía (el nombre no se lee). Las flechas que dibuja Android sobre la cámara llevan la OF (spec 036), como los recuadros | se olvidan al terminar; las líneas, como las de la guía |
| Teléfono del receptor anotado al revisar una línea de la guía o una corrección de la IA («Cargar la guía», dueño 2026-11-13; lo saca de Infologistic) | memoria del teléfono (la línea, sin IndexedDB) y, al crear, el `telefono` del pedido. No va a la IA, a Cloud Vision ni a los buscadores: la guía ya se leyó, y al ubicar sale solo la dirección (`lectura/telefono-linea.ts`, prueba `guia-telefono.test.mjs`) | la línea, al cerrar la ventana; el pedido, al cierre del día |
| Coordinación WhatsApp | teléfono · servidor (correlación sin datos personales) | cierre del día (servidor: máx. 72 h) |
| Burbuja sobre Google Maps (OF, nombre, dirección de la parada activa; desde la spec 046 también la foto del paquete en miniatura y la dirección, el nombre y si tiene teléfono de las 3 que siguen), APK | memoria del teléfono (la miniatura se olvida con los datos del día, `olvidarMemoriasDelDia`); su aviso fijo dice solo «ARES · Parada N», porque se ve con el teléfono bloqueado. Para abrirse al llegar compara en el teléfono la ubicación del auto (la que ya pide Google Maps) con el punto de la parada; no la guarda ni la envía | mientras haya una parada activa (spec 020) |
| Calles aprendidas (spec 044, dueño 2026-11-20): cómo viene escrita una calle → su nombre oficial, sin número de casa, OF, nombre ni fecha de un pedido (store `callesAprendidas`, v8, y `encomienda_calles_aprendidas`, 0009). Un nombre de calle no identifica a nadie; la base rechaza un número de 3 dígitos o más | teléfono · servidor | no vence (lo malo lo borra el jefe) |
| Actividad (entrega/no entrega, hora) | servidor | sin datos del destinatario. Corregir una parada cerrada (spec 033, G5) borra ese evento por su id: no manda nada más |
| En memoria: distancias, respuestas de Google, accesos revisados y la foto del mapa de cada dirección (estampilla) | memoria del teléfono | al borrar el día (spec 033, G5: los accesos y las estampillas antes quedaban hasta cerrar la app) |

Solo sobreviven conteos (asignados, entregados, no entregados).

**Qué sale del teléfono** (dueño, 2026-11-07):
- La etiqueta, nunca: el nombre, el teléfono y su foto se leen con ML Kit dentro de la APK, sin red
  (spec 021). `/api/lectura` rechaza la etiqueta antes de mirar la clave (prueba en
  `privacidad.test.mjs` y `etiqueta-en-el-telefono.test.mjs`).
- La guía sí va a la IA y a Cloud Vision para leerla: el dueño la considera sin datos personales,
  porque trae solo la OF y el destino, sin nombre ni teléfono. Igual figura en §3, para que Starken
  la autorice junto con los demás proveedores (§6.2).

## 3. Subencargados

| Proveedor | Recibe | Desde | País | Retención | Autorización Starken |
|---|---|---|---|---|---|
| OpenRouteService (HeiGIT, en uso desde 2026-10-30; desde la spec 031 es solo el respaldo: la ruta se arma con la red de calles que la app lleva adentro, en el teléfono, y ORS recibe coordenadas solo si esa red no bajó, si un punto queda fuera de ella o si el conductor lo elige en Diagnóstico; la matriz de distancias por calle con que se ordena la ruta, y el trazado del día (spec 019). Desde la spec 020 ya no recibe la posición del auto tramo a tramo: los km a la parada se miden en el teléfono sobre la línea del día; lo que contesta queda en memoria del teléfono y se olvida al cerrar el día, spec 017) | coordenadas de las paradas y de la partida (sin nombre, teléfono ni dirección) | teléfono | Alemania (UE) | a verificar | pendiente |
| OpenStreetMap/Nominatim (en uso) | dirección | teléfono | UK/UE | a verificar | pendiente |
| Google Cloud Vision (en uso; spec 005; lee el texto de la foto de la guía. Desde la spec 021 ya no recibe etiquetas) | fotos de la guía (OF y destino, sin nombre ni teléfono) | servidor (tránsito, `/api/texto`) | EE.UU. | según términos de Google Cloud | pendiente |
| Google Maps (app) (en uso desde 2026-10-29; desde la spec 020 es la navegación: los km de la parada, «Navegar» en la burbuja de ARES y, con la burbuja en curso, cada parada nueva abren Google Maps navegando. La burbuja, con la OF y a quién, es una ventana de ARES en el teléfono: Google no la ve) | coordenadas de ESA parada (sin nombre, teléfono ni dirección) y, desde 2026-11-26, un punto de paso: un punto de la calle por la que la ruta de ARES llega a ella, ~30 m antes de la última esquina (`geo/punto-de-paso.ts`), para que Google llegue en el sentido planeado | teléfono (abre la app de Google Maps o su enlace en el navegador) | EE.UU. | según términos de Google Maps | pendiente |
| Google Geocoding (en uso; spec 016; desde la spec 019, toda dirección con número: es el que da el número de casa) | dirección (sin nombre ni teléfono) | servidor (tránsito, `/api/geocodificar`) | EE.UU. | según términos de Google Maps Platform | pendiente |
| Meta WhatsApp Cloud API (inactivo) | teléfono, nombre, id correlación | servidor | EE.UU. | según Meta | pendiente |
| Anthropic (en uso, piloto; spec 005: las fotos de la guía; spec 018: las direcciones que no se ubicaron y, desde 2026-11-16, las que quedaron dudosas (solo la calle o calle repetida; la cuadra no va desde la spec 049), sin nombre ni teléfono. Desde la spec 021 ya no recibe etiquetas; antes, desde 2026-10-28, recibía todas para describir el paquete) | fotos de la guía (OF y destino, sin nombre ni teléfono); direcciones y lo que devolvieron los buscadores (sin nombre ni teléfono) | servidor (tránsito, `/api/lectura`, `/api/direccion-ia`) | EE.UU. | ≤30 días API; cero retención a solicitar | pendiente |

No reciben datos de destinatarios: Supabase (solo actividad y fichas de conductores),
OpenFreeMap (el mapa del conductor desde la spec 019: recibe solo los pedidos de los trozos de
mapa de la zona que se mira y, al armar la ruta, de la zona de cada parada —unos 2 km, para ver
qué calles tiene alrededor—, sin puntos, nombres ni direcciones; desde la spec 047, una vez al día, la
misma caja fija de Arica para verse sin conexión, sin nada de la ruta). Mapbox ya no recibe nada: salió
en la spec 019 (2026-11-06); el escáner de Google de la APK tampoco: la app dejó de usarlo el
2026-12-02. Tampoco el lector de texto de la APK (ML Kit con el modelo dentro de la APK: la foto
de la guía y los cuadros de la etiqueta se leen sin red). Tampoco el narrador (APK 1.18.0, dueño
2026-12-02): dice la dirección y el nombre de la parada que sigue con la voz de Android, solo con
voces instaladas en el teléfono; las que necesitan conexión no se ofrecen ni se usan
(`NarradorPlugin.java`, `lib/nativo/narrador.ts`). El WhatsApp propio del conductor se incluye en
la autorización para dejarlo explícito.

## 4. Seguridad

- Destinatarios solo en el teléfono, borrados cada día · RLS por rol · secretos solo en
  servidor (`server-only`) · servidor sin fotos ni cuerpos en logs.
- Día cerrado → la app muestra "No entregados" y borra pedidos y ruta; un día anterior con datos
  se borra al abrir · cerrar sesión borra todo (con aviso; primero se cierra la sesión y después se
  borra, spec 033) · cuenta sin ficha o desactivada → la
  app borra al abrir con señal (spec 007) · teléfono con bloqueo.
- La APK de **depuración** (solo para probar contra el PC) registra en el log de Android lo que pasa
  por el puente de Capacitor, incluido el texto de una etiqueta; la firmada no. Se usa solo en el
  teléfono del dueño (spec 028).
- APK firmada con una clave que no entra al repositorio · permisos: cámara para el escáner en vivo
  (desde la 1.6.0, spec 028; se pide al abrirlo) · llamar y ubicación con la app
  abierta; sin registro de llamadas desde el 2026-11-06 (spec 020). La burbuja escucha la ubicación
  pasiva solo mientras navega, para abrirse al llegar.

## 5. Incidentes y titulares

- Pérdida del teléfono: desactivar la cuenta → exposición máxima: el día en curso → avisar
  a Starken sin demora (decide notificar a la Agencia) → registrar aquí.
- Solicitudes de titulares: derivar a Starken (ARES no guarda días anteriores).

## 6. Lista para el lanzamiento oficial

1. Contrato con Starken con lo del art. 15 bis (objeto, duración, finalidad, datos,
   titulares, obligaciones); si falta, anexo. *(dueño + abogado)*
2. Autorización escrita de Starken para cada subencargado en uso de §3. *(dueño)*
3. Mecanismo de transferencia internacional por proveedor (cláusulas tipo, DO 19-12-2025, u
   otro del art. 28). *(abogado)*
4. Anthropic: aceptar Términos Comerciales (incluyen DPA) y pedir cero retención. *(dueño)*
5. Hosting: confirmar que los logs no guardan cuerpos de solicitudes. *(desarrollo)*
6. Informar a los conductores qué datos suyos se tratan. *(dueño)*
7. Registrar las autorizaciones en el panel y activar modo "oficial" (spec 007). *(dueño)*

## Fuentes

Ley 21.719 (BCN): https://www.bcn.cl/leychile/navegar?idNorma=1209272 ·
Cláusulas tipo (DO): https://www.diariooficial.interior.gob.cl/publicaciones/2025/12/19/44328/01/2742586.pdf ·
Encargados: https://blog.hackmetrix.com/proveedores-y-transferencia-internacional-en-la-ley-21-719/ ·
DPA Anthropic: https://www.anthropic.com/legal/data-processing-addendum ·
Retención API: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
