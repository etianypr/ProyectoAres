---
name: lectura-starken
description: Úsala cuando vayas a tocar, revisar o proponer algo sobre lo que la app del conductor lee de Starken. Cubre la guía de despacho (fotos de a una, «Leer las fotos juntas», «Pegar el texto de Google Lens», revisar líneas OF + destino, «Crear pedidos») y la etiqueta (escanear, código de barras, OF, bulto, «PARADA n de N», foto de la etiqueta, POR PAGAR, teléfono, tres toques). Archivos: src/lib/encomiendas/lectura/, paquete.ts, local/lectura-cliente.ts, almacen/carga.ts, api/lectura, api/texto, cargar-guia.tsx, escaner-vivo.tsx y lib/nativo (escáner en vivo, ML Kit). También para las specs 005 y 021, y antes de sumar IA, Cloud Vision u OCR.
---

# Lectura de la guía y la etiqueta de Starken

Sirve para tocar la carga del día (paso 1 del flujo) y el escaneo al cargar el auto (paso 4) sin
romper lo que ya se aprendió en terreno. Las reglas vienen de `AGENTS.md` y de las specs 005 y
021. Si esta skill no coincide con ellos, valen `AGENTS.md` y la spec, y hay que avisar la diferencia.

## Antes de tocar nada
1. `AGENTS.md`: «El flujo del conductor» (pasos 1 y 4), «OF», «Pedidos con problemas (⚠)» y
   «Escaneo de la etiqueta de Starken».
2. ¿Toca la foto o el texto de la etiqueta? Las specs 021 y 028 están **hechas** (resumen en
   `docs/HOJA-DE-RUTA.md`): la etiqueta se lee solo en el teléfono, con ML Kit, sin IA ni Cloud
   Vision. No sumes IA ni proveedores a la etiqueta.
3. Por qué la lectura es como es: `specs/005-carga-rapida-pedidos/tasks.md` (T032–T034) y
   `research.md` (formato del código y de la guía). Para el ⚠ en el pedido: `specs/022-pedidos-con-problemas/spec.md`.
4. El recorrido función por función y botón por botón está en `references/flujo-y-codigo.md`.

## Lo que ya está decidido (no se «corrige»)
- **La OF de la etiqueta sale solo del código de barras o de lo que escribe el conductor**, nunca del
  texto impreso ni de la IA. Es la llave entre la etiqueta, el pedido y la parada, y un dígito mal
  leído le pone a este paquete el nombre y el teléfono de otra persona. La OF impresa (`ofImpresa`)
  solo sirve para **rechazar** una foto o un texto de otra etiqueta y para confirmar la lectura
  (`ofConfirmada`; spec 017, E4). La OF de la *guía* sí sale del texto o de la IA, y por eso el
  conductor revisa cada línea antes de crear los pedidos.
- **Código** (`leerCodigoEtiqueta`): un Code 128 de 26 dígitos que empieza con `92`. La OF va en los
  dígitos 15–23 (`slice(14, 23)`) y el bulto en los 24–26. Prefijos vistos: `9200002256` (normal) y
  `9210002256` (EXPRES). Cualquier otro número es una OF escrita a mano, sin bulto.
- **OF sin regla de largo** (`ofValida`): deja solo los dígitos (acepta espacios, puntos y guiones) y
  les quita los ceros a la izquierda. Devuelve `null` si hay otra cosa o si es todo ceros. Sin los
  ceros, la OF del código (`007000123`) calza con la de la guía (`7000123`).
  - Una OF de 7 dígitos bloqueó la guía (terreno 2026-10-28), y "máximo 9" tampoco era la solución.
  - La de otro largo no lleva ⚠ ni bloquea (dueño, 2026-11-06; `ofDistinta` salió). `LARGO_OF = 9`
    queda solo para leer la nómina.
  - Solo frena «Crear N pedidos» una línea sin dígitos de OF o sin destino.
- **POR PAGAR nunca se supone $0** (FR-015, SC-006: es plata del conductor). Otra cosa es un «$0»
  impreso en «Total Monto O.F.» sin POR PAGAR: es «no se cobra» (dueño, 2026-11-08; la EXPRES no trae
  CONTADO). `totalImpreso` (0 incluido) y `monto` (nunca 0) están separados en `etiqueta/campos.ts`.
  - `porPagar` es `true` solo si dice POR PAGAR. CONTADO y CTA CTE dan `false`, aunque traigan monto.
  - Sin la palabra de pago queda `null` y se marca como dudoso.
  - Un número igual a una OF de la etiqueta, o sin «$» y de 7 cifras o más, no es monto (`esOf` en
    `etiqueta/campos.ts`): la OF impresa bajo «Total Monto O.F.» se cobraba entera (dueño, 2026-11-26).
  - El monto sale de «Total Monto O.F.» (también «0.F.», como lo lee ML Kit). Si es 0 o no está, queda
    `null` y la pantalla dice «POR PAGAR · monto por revisar».
- **Solo lo necesario para repartir** (FR-017, constitución V): destinatario, teléfono, dirección, pago,
  monto, bultos y OF impresa. Nunca RUT, remitente, correo ni cuenta corriente.
  - El teléfono va en formato +569 con `normalizarTelefono` (`lib/comun/telefono.ts`). Si vienen 8
    dígitos sueltos, le agrega el 9.
  - La foto queda como foto del paquete (`guardarFoto`), solo en el teléfono.
- **La dirección de la etiqueta no cambia sola**: `direccionDistinta` muestra un aviso y el botón
  «Usar la dirección de la etiqueta» (`cambiarDireccion` + `ubicarDireccion`), y después se rehace la
  ruta. Al comparar no cuentan las tildes, los signos ni «, ARICA…».
- **Lo ya cargado no se pisa**: el nombre y el teléfono se quedan, salvo con una lectura de OF
  confirmada. Ojo, esto no cubre el pago (ver «Huecos»).
- **Escanear dos veces el mismo bulto no lo duplica**: `bultosEscaneados` guarda la lista de números de
  bulto, y la pantalla muestra «Bultos: 1 de 2 · falta 1».
- **OF que no está en el día**: «Este paquete no está en los pedidos de hoy» → «Agregar como pedido»,
  que abre el formulario con la OF puesta. En el escáner en vivo la etiqueta se sigue leyendo y el
  formulario trae además lo firme, el bulto y la foto (`EtiquetaParaPedido`, `guardar-etiqueta-viva.ts`;
  dueño, 2026-11-25). Antes, si el código de barras difiere de **un solo** pedido
  sin etiquetas escaneadas solo en «0»/«8», es ese pedido y su OF se corrige con la del código (spec 039:
  al escanear la nómina el lector ve «0» donde hay un «8»). Nunca con una OF escrita a mano.
- **Escanear la nómina** (spec 039): las OF del escaneo caen en un rango (mediana de las firmes ± 1 000 000,
  `lectura/rango-nomina.ts`) y un «0» con «8» al lado en sus votos es un «8» (`decidir`). Juntar
  lecturas que difieren solo en 0/8 se midió y se descartó (juntaba encargos vecinos). Lo ya leído no vuelve
  atrás (`revisarParecidas`): el mismo número es un encargo, una firme no vuelve a «por confirmar» por algo
  parecido leído después, y la misma calle con otro número de casa son dos encargos.
- **Tres lectores por cuadro** (`sumarCuadroNomina`): la boleta (`nomina.ts`), la guía «OF: … DESTINO: …» y
  la lista de la app de Starken en el teléfono (`lista-flete.ts`, spec 045: OF de 9 dígitos sola, nombre que
  se salta, dirección que termina en «ARICA»; el número del conductor se ignora). Un formato nuevo va en su
  propio lector con la misma salida, y la dorada de la boleta (`nomina-rapida.test.mjs`) queda idéntica.
  La 044 limpia los errores de lectura del destino (`limpiarDestino` → `corregirLectura`).
- **Funciona sin señal**: el escáner en vivo y el lector de texto (ML Kit) vienen dentro de la APK, y
  los datos van a IndexedDB. No hay lecturas pendientes con reintento (T009 y T023 se descartaron): si
  no sale texto, se pega o se escribe.
- **La guía se fotografía de a una foto con la cámara**. Las fotos se juntan en una bandeja y se leen
  con «Leer las N fotos juntas» en **una** consulta: es ~20 % más barato y la IA junta las filas
  repetidas.
  - Ofrecer solo la galería ya fue un "no me hiciste caso" del dueño (2026-10-27).
  - Caben hasta `MAX_FOTOS_GUIA` = 6 fotos, y se comprimen de a una porque un teléfono barato se
    queda sin memoria (spec 017, E10).
- **Con la IA encendida, en la guía manda la IA (Opus) y el texto del teléfono controla, gratis**
  (T033). Con un lector solo, cada foto daba 14, 6… líneas.
  - Si el teléfono ve una OF de 9 dígitos que la IA no trajo (`faltanEnLaPrimera`), se relee con
    `revisar=1`.
  - Una OF repetida se queda con su mejor lectura, y el MONTO NETO se conserva para compararlo (E11).
- **La guía no trae nombre ni teléfono**, e Infologistic no tiene API (no se vuelve a preguntar). Si
  falta el teléfono, se consulta a mano en Infologistic.
- **En el paquete no se escribe nada**: la parada muestra la OF y la descripción
  (spec 003).

## Dónde está cada cosa
| Qué | Archivo (en `src/`; `lectura/` y `local/` están en `lib/encomiendas/`) |
|---|---|
| Código de barras → `{ of, bulto }` | `lib/encomiendas/lectura/codigo-barras.ts` |
| OF y paquete: `ofValida`, `ofDistinta`, `formatoOf`, `nombreVisible`, `textoReferencia` · buscar por OF o dirección: `buscarPedidos` | `lib/encomiendas/paquete.ts`, `lib/encomiendas/buscar-pedidos.ts` |
| Texto de la guía: `leerGuia`, `armarGuia`, `limpiarDestino`, `guiaDesdeIA`, `faltanEnLaPrimera` | `lectura/guia.ts` |
| Texto de la etiqueta: `leerEtiqueta`, `pagoDe` (carpeta: `campos`, `zonas`, `formatos`, `votos`, `sesion-viva`) | `lectura/etiqueta/` |
| Orden y recorte por posición (dos columnas, la etiqueta de cada código; la etiqueta mide al menos lo que sus renglones aceptados: código chico en etiqueta ancha) y las claves mal leídas o cortas (`conClaveBienEscrita`: «JESTINATARIO», «SULTO:» → «BULTO:», «REMIT.» de la etiqueta WEB → «REMITENTE:»; y el «REF #…» de la tienda pegado al nombre, `REF_AL_FINAL`): `textoDeLaEtiqueta`, `codigosConCaja` | `lectura/etiqueta/posicion.ts`, `claves-mal-leidas.ts` |
| Caja nueva solo con su código confirmado (2 cuadros iguales; 3 si se parece a otro visto: la mala lectura, dueño 2026-12-03). También en 1 cuadro con su OF impresa al lado, igual a la del código, si el bulto es creíble (el 1 o hasta el total impreso) y no se vio esa OF con otro bulto: con cinta o plástico el código sale de a ratos y la caja no se abría (terreno 2026-12-03); la mala lectura no trae la OF impresa | `lectura/etiqueta/sesion-viva.ts` (`VistosCodigos`, `VISTAS_CODIGO_NUEVO`, `VISTAS_PARECIDO`, `impresa`); medido con `npm run medir:lectura` («códigos mal leídos»: igual que antes, 0 inventadas) |
| Foto del paquete apenas la caja es del día, sin esperar a leer todo (dueño, 2026-12-03); solo la del cuadro (APK ≥ 1.13.0), solo de esta etiqueta (`fotoEsDe`), hasta 4 intentos; al cerrar se saca solo si falta | `_hooks/guardar-etiqueta-viva.ts` (`pedirFotoAlAbrir`), `use-escaner-vivo.ts`; prueba `foto-al-abrir.test.mjs` |
| Contrato y salida de la IA: `LADO_MAXIMO`, `MAX_FOTOS_GUIA`, `BYTES_MAXIMOS_FOTO` · `GuiaIA`, `EtiquetaIA` (zod) | `lectura/contrato.ts`, `lectura/esquemas.ts` |
| Claude (`server-only`): modelos, instrucciones, `leerFotos` | `lectura/servidor.ts` → `app/api/lectura/route.ts` |
| Cloud Vision (`server-only`) | `lectura/vision.ts` → `app/api/texto/route.ts` |
| Qué lector se usa en el teléfono: `leerFotosGuia`, `leerImagen`, `ErrorLectura` | `lib/encomiendas/local/lectura-cliente.ts` (+ `foto.ts`) |
| Almacén: `crearDesdeGuia`, `aplicarLecturaEtiqueta`, `avanceCarga`, `sinEtiquetaEscaneada` | `local/almacen/carga.ts` (`cambiarDireccion` en `pedidos.ts`, `guardarPaquete`/`guardarFoto` en `paquete.ts`) |
| Texto de una foto (`textoDeFoto` → `Telefono.leerTexto`; el escáner de Google salió el 2026-12-02) | `lib/nativo/telefono.ts`; Java en `android/…/TelefonoPlugin.java` (solo leer) |
| Pantallas de la guía (tres pasos, 2026-11-13) | `_componentes/cargar-guia.tsx`, `pasos-guia.tsx`, `fotos-guia.tsx` (hook), `visor-guia.tsx`, `revision-guia.tsx`, `lineas-guia.tsx`, `fin-guia.tsx`, `pie-guia.tsx`; teléfono de la línea: `lectura/telefono-linea.ts` |
| Escáner en vivo (spec 028): cámara, votos por cuadro, pantalla y sonidos | `lib/nativo/escaner-vivo.ts` (+ `android/…/EscanerVivoPlugin.java`), `lectura/etiqueta/votos.ts`, `_hooks/use-escaner-vivo.ts`, `_componentes/escaner-vivo.tsx` (+ `panel-vivo.tsx`, `datos-etiqueta.tsx`), `lib/comun/sonidos-escaner.ts` |
| Sin cámara: «Ingresar OF» en el mismo escáner en vivo (el clásico salió el 2026-12-02) | `escaner-vivo.tsx`, `_hooks/use-camara-viva.ts` |
| Quién las abre · de dónde sale `lecturaIA` | `ventanas-pantalla.tsx` · `conductor/encomiendas/page.tsx` (`lecturaIADisponible()`) |

## Cómo hacer los cambios típicos
- **Una variante nueva en la etiqueta o la guía** (un formato distinto o un error del lector):
  1. Copia el texto tal como lo lee ML Kit o Lens, con datos inventados, en
     `pruebas/fixtures/lectura/`.
  2. Escribe una prueba que falle en `pruebas/lectura.test.mjs`.
  3. Ajusta la regex de `leerEtiqueta` o `leerGuia`. Se tolera el error en la palabra clave
     (`[O0]F`), nunca se "corrige" el valor.
  4. Con la 021 hecha, un formato nuevo se suma solo en `lectura/etiqueta/formatos.ts`.
- **Una pantalla de carga o de escaneo**: botón renombrado → también en `_componentes/ayuda.tsx`;
  `cargar-guia.tsx` y `escaner-vivo.tsx` se dividen si pasan de ~400. Se
  recorre con `recorrer-conductor`; el escáner y ML Kit solo existen en la APK (`apk-local`).
- **Un dato nuevo de la etiqueta en el pedido**: cambia el formato de datos, así que se pregunta
  antes.
  - Se toca `Pedido` (`almacen/tipos.ts`), `alDia` (`almacen/migrar.ts`), `crearDesdeGuia`,
    `aplicarLecturaEtiqueta` y `docs/CLASES.md` §1.
  - Usa las skills `base-local-idb` y `privacidad-destinatarios`. Nada de esto sube al servidor.
- **Ubicar las direcciones de la guía** (después de «Crear») ya es otro tema: skill `direcciones-arica`.

## Plata y cupos
- **Anthropic** (`lecturaIA` = hay `ANTHROPIC_API_KEY` en el servidor):
  - Guía: Opus, ~US$0,03 por foto (~US$3 al mes). Releer es otra consulta.
  - Etiqueta: US$0 desde la 021 (rama `021-lector-etiquetas`, 2026-11-07): ya no va a la IA. En
    `main`, hasta el merge, se sigue mandando cada una a Haiku (~US$5–9 al mes).
  - Además, después de crear los pedidos, «corregir con IA» (spec 018) también gasta.
- **El modo prueba no apaga la IA.** Con la clave en `.env.local`, recorrer con fotos gasta. Antes de
  hacerlo, pregunta y di cuántas fotos son y cuánto cuestan. Sin gastar: deja la clave vacía o usa
  «Pegar el texto de Google Lens» con un texto inventado.
- **Cloud Vision**: ~US$1,50 cada 1.000 fotos (1.000 gratis al mes). `AGENTS.md` dice que está apagada
  en la clave, pero el código igual llama a `/api/texto` (ver «Huecos»).
- **ML Kit** (el texto y el escáner) no cuesta nada y no usa la red. Las pruebas reemplazan el `fetch`:
  no gastan.

## Pruebas
- Siempre: `npm test`, `npm run lint` y `npm run build`.
- Las de este tema corren sin red en ~10 s (65 pruebas el 2026-11-05):
  `node --import ./pruebas/registrar.mjs --test pruebas/lectura.test.mjs pruebas/lectura-servidor.test.mjs pruebas/etiqueta-en-el-telefono.test.mjs pruebas/carga.test.mjs pruebas/paquete.test.mjs pruebas/vision.test.mjs pruebas/listo-para-terreno.test.mjs`
- Los cambios de lectura, pago o privacidad llevan una prueba enfocada nueva (constitución III). Cómo
  escribirla, sus patrones y los fixtures: `references/pruebas.md`.
- Datos inventados (`+56912345678`, OF `200000002`, calles reales con números inventados). Una
  etiqueta real (los ejemplos del dueño, 021 T002) se revisa una por una antes de entrar al repo.
- La pantalla no tiene pruebas de React: se recorre con `recorrer-conductor`.

## Pendientes
- **021 y 028**: hechas (2026-11-08); falta terreno.
- **El mejor escáner (dueño, 2026-12-01; APK 1.17.0, sin probar en el V2430):** lectura por posición
  (`posicion.ts`: dos columnas; con la caja del código, solo el texto de su etiqueta y con dos
  códigos cada renglón al más cercano), la duda de cada cuadro vota (`votos.ts`), letras dentro del
  teléfono (`digitosLeidos`), la foto respeta las dudas (`sinLoDudoso`) y se prueba girada
  (`TelefonoPlugin.leerTexto({ girar })`), códigos Code 128/ITF con caja y enfoque al centro
  (`EscanerVivoPlugin`, `LectorCuadros`). **Medir** con etiquetas reales: `LADO_ETIQUETA` y
  `LARGO_ETIQUETA` (tamaño de la etiqueta en anchos del código) y si conviene leer el texto en un
  recorte ampliado de la etiqueta (letra chica de lejos), que quedó sin hacer hasta medir. Los
  formatos de hoy están congelados en `pruebas/etiqueta-dorada.test.mjs`.
- **Medir sin teléfono (2026-12-01):** `npm run medir:lectura` pasa pilas de cajas inventadas por el
  escáner en vivo (`pruebas/etiqueta-sintetica.mjs`, el mismo cuadro a cuadro del hook) y nóminas por
  el barrido (`barrido-sintetico.mjs`). Lo que manda: datos guardados equivocados en 0. Arreglado con
  sus números: texto sin ninguna palabra de etiqueta no vota (`deEtiqueta`: el giro equivocado daba la
  OF dada vuelta como teléfono); tras una caja al revés se prueba primero derecho (`siguienteGiro`);
  un celular con un dígito de confianza < 0,5 no vota (`sinDigitosDudosos`, el número entero);
  la caja a medio leer no pierde el turno con una ya leída a la vista; se guarda lo firme del momento
  en que sonó «Leída»; dos DESTINATARIO distintos → ninguno; letras en el monto y cifra suelta de 1–2
  dígitos (no $1); ✎ guardado (`Pedido.telefonoAMano`). Nómina: palabras del pie enteras
  (`FIN_DIRECCION`: «PLATAFORMA»), papel torcido (`inclinacionDe`: el nombre entraba al destino),
  misma calle con otro número = dos encargos (`delMismoBloque` con `otraCasa`; la dorada de 100 OF
  pasó de 92 firmes a 100). Medido y sin cambio: votar el texto de los cuadros sin código solo con la
  OF impresa (igual) o nunca (peor); el número de casa al votar el destino (0 errores). Decidido por
  el dueño: el teléfono pide 2 votos de ventaja (`VENTAJA_TELEFONO`; 34 → 20 equivocados de 800,
  98,5 → 96,8 % completas).
  Segunda vuelta (2026-12-02), con la pila revuelta (cajas de costado y la anterior a la vista): sin
  posición o sin código, el texto vota solo con la OF exacta (dueño; con la APK 1.16, equivocados
  115 → 17); con el texto girado 180° las cajas de los códigos se pasan al cuadro girado
  (`cajasEnElTexto`; a 90/270 no, sin saber el sentido); con texto revuelto junto al código no se
  toma el resto del cuadro (`LETRAS_REVUELTAS`); la APK 1.17.0 manda la confianza de los grupos del
  teléfono («+56 9 1234 5678», `numerosLargos`) y `sinDigitosDudosos` tapa el celular entero.
  Medido y sin cambio: girar tras 2 cuadros (más equivocados), dos OF impresas = dos etiquetas
  (peor), el resguardo de otro número solo con 3+ cuadros en la nómina (peor). Quedan en la nómina:
  una OF leída en el borde del cuadro con la dirección de otro bloque (3 en 2.700 encargos, dos
  pasadas). La línea entregada firme que otra pasada muestra como mala lectura de otra vuelve a «por
  confirmar», sin borrarse (dueño, 2026-12-02; `lineasDelBarrido().dudan`, `volverAConfirmar`).
  Tercera vuelta (2026-12-02): el giro se decide con el texto de la caja en curso (`textoParaGirar`:
  la vecina legible a la vista impedía girar; pila revuelta 85,8 → 92,5 % completas); de costado, el
  sentido del cuarto de vuelta sale de dónde queda el número impreso de cada código
  (`cajasEnElTexto` con los renglones); un código sin su caja también pide la OF exacta; la foto de
  la etiqueta trae la confianza por dígito (APK 1.17.0, `TelefonoPlugin` → `numerosLargos`) y tapa
  el celular dudoso de cada lectura. Costo por cuadro (PC): etiqueta 0,17 ms, nómina 1,3 ms
  (`inclinacionDe` 0,04).
  Última vuelta (2026-12-02, revisión independiente): la salida de «Leída» guarda los votos del
  momento en que sonó; una caja «fuera de la guía» que vuelve a la vista no se reabre; el monto sin
  imprimir ignora el renglón suelto chico; en la nómina, dos casas de una calle se separan solo si
  ninguna lectura comparte número (`casa-nomina.ts`), el número de casa se toma antes del « .» que
  cierra la dirección (el renglón de valores colado «0 CTAC 0» las juntaba), y una OF vista en ≤ ⅓ de
  los cuadros de otra, junta y con la misma dirección firme, queda por confirmar (vecinos: 2 OF
  firmes equivocadas → 0). Nómina: boleta 99,7 %, cámara cerca con vecinos 98,3 % (7 perdidos: la
  OF real nunca se leyó y su mala lectura quedó firme; sin la guía no se distingue).
  Lo que queda equivocado es casi todo un brillo con confianza alta (no se ve) o en «+56 9 1234 5678»
  (palabras cortas, sin confianza). La foto de la etiqueta (dos lecturas) no se mide así: sus errores
  están correlacionados; se mide con fotos reales.
  De cerca (2026-12-04, rama `arreglo-escaner-terreno`; reglas en `AGENTS.md`): ancla del cuadro sin
  código (`de-cerca.ts`), veto del teléfono del remitente (`Votos.vetados`), bulto impreso en la
  confirmación, letra pegada al número y celular partido (`posicion.ts`), 3 intentos de foto al abrir
  y enfoque dirigido (APK 1.19.0). «letra chica, se acerca» 5,3 → 96 % completas, 45 → 4 equivocados;
  el resto igual o mejor. **Medir en terreno:** que acercar lea el teléfono, y si enfocar cada 4 s
  desenfoca de a ratos (Diagnóstico «Tiempos»).
- **Fotos del dueño (2026-11-25, rama `arreglo-escaner-etiquetas`)**: 20 etiquetas, 5 formatos
  (Starken normal, Lion, «REFERENCIA» de terceros, Starken temporal y una de Falabella sin código de
  Starken), 6 al revés o de costado. Los fixtures `etiqueta-referencia.txt`, `etiqueta-temporal.txt`
  y `etiqueta-starken-tienda.txt` están **transcritos**: reemplazarlos por el texto de «Copiar
  anonimizado» al leerlas en el teléfono. Las fotos no entran al repo. El cuadro a cuadro del escáner
  en vivo está en `lectura/etiqueta/sesion-viva.ts`.
- **Capturas de terreno (2026-12-03, rama `arreglo-escaner-terreno`)**: 4 etiquetas que no se leyeron.
  Tres («REFERENCIA» con cinta encima y la «R13 SANTIAGO» sobre plástico) nunca abrieron su caja: la
  tarjeta seguía en la anterior → confirmación con la OF impresa. Una «REFERENCIA» dejó «SULTO» de
  nombre (BULTO mal leído). Una de un 6.º formato, **WEB** («STARKEN 1 … Sin empaque»: remitente
  arriba con «REMIT.», «DIR.» y «TEL.», nombre con «REF #…» pegado), abrió pero nunca leyó nombre ni
  teléfono: letra chica de lejos y, aunque se leyera, el «REF» anulaba el nombre y la «DIR.» del
  remitente salía como otra dirección. Su prueba está **transcrita** (`etiqueta-posicion.test.mjs`).
  Queda: si ML Kit no lee «REMIT.», la «DIR.» del remitente vuelve a ser la primera dirección; leer el
  texto en un recorte ampliado (letra chica de lejos) sigue sin hacer, porque toca `android/`.
- **005**: probar con ≥ 50 etiquetas reales (T030) y correr el quickstart
  (T031).
- **022 y 049**: el ⚠ en el pedido y el aviso dos paradas antes; son cinco (sin ubicar, calle
  repetida, solo la calle, lejana y horario). La etiqueta con otra dirección se ofrece al escanear
  (`Pedido.direccionEtiqueta`) y el paquete fuera de la guía entra sin ⚠ (spec 049).

## Huecos del código (verificados; se avisan, no se arreglan sin pedido)
Detalle y cómo reproducirlos: `references/flujo-y-codigo.md` §5.
- ~~`aplicarLecturaEtiqueta` pisaba el pago, el monto y los bultos sin OF confirmada~~: arreglado en la
  rama 021 (2026-11-08, `carga.test.mjs`). Siguen la regla del nombre y el teléfono, y «no se cobra»
  borra el monto. La `referencia` todavía la pisa cualquier lectura (hoy solo viene de los tres toques).
- Una OF escrita a mano (sin bulto) muestra la parada pero no suma a `bultosEscaneados`. El contador
  x/N no avanza y la OF sigue en «Sin etiqueta escaneada», salvo que después se lea el bulto del texto.
- ~~`leerEtiqueta` tomaba el teléfono del remitente si iba antes~~: la zona del remitente no da
  teléfono (021) y, a dos columnas, `posicion.ts` lee cada columna entera (2026-12-01).
- Un adhesivo con otro teléfono DESPUÉS de «DESTINATARIO» cae en su zona (la zona no se cierra): con
  la caja del código (APK 1.17.0) queda fuera si está lejos de la etiqueta; si no, dos teléfonos dejan
  el teléfono por revisar y ese cuadro no vota.
- `/api/texto` se llama en cada foto **de la guía** (la etiqueta ya no, desde la 021) si existe
  `GOOGLE_VISION_KEY` o `GOOGLE_MAPS_KEY`. Si la API está
  apagada, Google rechaza la foto (502) y el teléfono vuelve a intentar con la siguiente, porque solo
  deja de preguntar con un 503. La foto sale del teléfono igual.

## Docs que hoy no calzan con el código
- `docs/ARQUITECTURA.md` §1 («foto que el teléfono no pudo leer»), `docs/CLASES.md` §4 («si no
  alcanza, la IA») y `docs/HOJA-DE-RUTA.md` (fila 005, «solo si el teléfono no pudo leer») dicen
  otra cosa: en el código la IA lee toda guía y toda etiqueta cuando está encendida. `CLASES.md` §4
  tampoco nombra `vision.ts` ni `/api/texto`.
- `docs/PRIVACIDAD.md` §3 pone Cloud Vision «en uso», y `AGENTS.md` dice que está apagada en la clave.
- Spec 005: FR-008 y US2.3 (OF impresa con confirmación; hoy se escribe la OF), `BarcodeDetector`
  en los supuestos (no existe), `data-model.md` con `lecturasPendientes` (descartado) y un origen
  `etiqueta` que nunca se asigna («Agregarlo como pedido» crea `manual`), y `lib/whatsapp/telefono.ts`
  en T021 (hoy es `lib/comun/telefono.ts`).
- `pruebas/paquete.test.mjs`: la prueba se llama «exige 9 dígitos», pero comprueba lo contrario.
- `ayuda.tsx` nombra «Leer las fotos juntas» y «Crear pedidos». Los botones dicen «Leer las N fotos
  juntas» y «Crear N pedidos».
