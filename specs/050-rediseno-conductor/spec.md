# 050 · Rediseño de la app del conductor

Estado: en curso (rama `050-rediseno-conductor`). Pedido del dueño, 2026-11-30.

## Qué
La app del conductor queda visualmente igual al diseño del canvas
(claude.ai/artifact/QqEXzK184C3iuyyu3Xwjuy, versión 1796081940-6d40), copiado en `diseno/`
(una pantalla por `.dc.html`, 390×844; estilos en `diseno/ares.css`; índice en
`diseno/canvas.json`). Los `.dc.html` son la referencia visual, no código para copiar. El panel
del jefe (J1–J10) no se toca.

## Sistema
- Hoja sobre el mapa con dos alturas, como antes del rediseño (dueño, 2026-11-30: «el cambio es que
  exista el 3er nivel cuando antes hacíamos una pantalla completa»): cerrada = la cabecera medida
  (la parada con foto, OF, pago y botones; la app abre ahí) y abierta = 78 % de la pantalla. La
  alta (alto visible − 68 px; el V2430 muestra ~775, no 844) solo para lo que era pantalla
  completa: con Editar o Nuevo pedido encima, la hoja va de cerrada a alta y bajarla deja ver la
  cabecera del formulario (número, dirección, X) con el mapa. Buscar OF, Ayuda, Accesibilidad, Diagnóstico y las cámaras siguen a pantalla completa,
  como en el diseño. Los controles del mapa van 20 px sobre el borde de la hoja (Controles del diseño).
- Cabecera blanca con asa sobre fondo crema; Cargar guía, Cerrar día y los formularios son hoja alta.
- Número de parada en cuadrado (44 / 30 / verde), fichas sólidas con sombra del mismo color, lo
  neutro con contorno, fila destacada con barra de 4 px.
- Tarjetas blancas agrupadas (radio 18, borde de 1 px), formularios con ícono en cuadrado y barra
  naranja en el campo activo.
- Botones de 48 (44 dentro de tarjetas), botones de ícono de 48×48, títulos de 24/800.
- Sin «Volver» ni «Cancelar»: flecha atrás de Android y la X de la cabecera. Excepción: las salidas
  y los horarios de la parada llevan «Volver» al final (dueño, 2026-12-02).
- Logo con el trazado nuevo (patas cortas) de `diseno/M1-menu.dc.html`.

## Comportamiento (dueño, 2026-11-30)
- Buscador en vez de «Sin escanear» y «Faltan» (dueño, 2026-12-01: «es inútil que me marque los
  paquetes que están sin escanear, preferiría un buscador por dirección o OF y que si no se
  encuentra se pueda añadir ese pedido»; «como Spoke»): en Recorrer va bajo la barra de «Ruta del
  día», sobre las paradas (dueño, 01-12), y en Cargar vehículo donde estaba «Faltan». El campo
  «Buscar OF o dirección» abre el buscador a pantalla completa (M2, también desde el Menú). Busca
  entre todos los pedidos del día, sin red. Si no está: con una dirección, las sugerencias de
  Nuevo pedido; tocar una crea el pedido (sin nombre ni teléfono, «No se cobra») y lo mete a la ruta
  donde menos alarga («Agregado · parada N»); con una OF, «Agregar pedido» abre Nuevo pedido con
  ella. «Reanudar carga» salió (dueño, 2026-12-02): repartiendo, el ícono de escanear de arriba
  basta.
- Cargar guía resuelve todos los ⚠ de lugar: no se sale de «Listo» mientras quede uno («Resuelve
  N direcciones para seguir»). Con ⚠ pendientes y sin ruta, la app vuelve a abrir Cargar guía en
  «Listo». El reparto no muestra ⚠ de dirección y no hay pantalla «Resolver».
- Parada con varios pedidos: carrusel que se desliza (o se arrastra con el mouse), sin los puntos
  del diseño porque la siguiente asoma (dueño, 2026-12-01); las acciones van al pedido visible,
  que sale de la parada al marcarlo.
- Botón del medio de la parada como antes: con teléfono llama, sin teléfono escanea. «Ingresar
  teléfono» sale por completo. Editar pedido (hoja alta) se abre desde la ruta del día; la parada
  actual no lleva lápiz (dueño, 2026-12-01, como P1).
- Al marcar una entrega: «Entrega registrada · Deshacer» unos segundos.
- Ruta completada: «Cerrar día · N» con la cuenta del «Deshacer» antes de habilitarse (el 6 del
  diseño es un ejemplo; son 8 s); sin «Ahora no».
- Día finalizado: tiempo en ruta desde «Iniciar ruta» (`Ruta.inicioReparto`) hasta la última
  entrega marcada, con las dos horas.
- Nuevo pedido: «No se cobra» marcado por defecto.
- Etiqueta con otra dirección (dueño, 2026-12-01: «debería salir solamente una selección entre la
  que se leyó ahora y la que estaba en la guía antes»): solo las dos opciones, «Etiqueta» y «Guía»,
  con su dirección; un toque deja la elegida. Sin el texto «La etiqueta dice…» ni los botones
  «Usar…»/«Mantener…». Igual en el escáner en vivo (C5), el de Google y arriba del formulario
  (`elegir-direccion.tsx`).
- Textos del ⚠ de lugar: «Dirección en N lugares distintos» y «Solo calle encontrada · ubicación
  aproximada»; la opción que calza dice «✓ Coincide con la dirección».
- Notas del canvas que entran: «Confirmar n lecturas» sin abrirse sola (V2G8) y «Siguientes»
  anclado (V2G10). La de la nómina (V2G5) queda fuera.

## Fases
0. Componentes compartidos · 1. Cargar guía (V2G1–V2G12) · 2. Optimizar ruta (O1–O7) ·
3. Cargar vehículo (C1–C12) · 4. Recorrer (P1–P12) · 5. Cerrar día (D1–D4) ·
6. Menú, pedido y sesión (M1–M14) · 7. Burbuja (P9, `android/`, con visto bueno).

Cada sección: capturas a 390×844 lado a lado con su `.dc.html`, diferencias explicadas y visto
bueno del dueño antes de la siguiente.

## Hecho (30-11, sin commit)
- Fase 0 y sección 1 (Cargar guía, V2G1–V2G12) al detalle del diseño, después de la prueba del
  dueño. Lógica nueva: avance y «Cancelar lectura» de las fotos (`leerFotosGuia`), la lista «En
  vivo» de «Ubicando» (`ubicarCarga → alDireccion`, `contarDirecciones`), «OF dudosa» y
  «Destino incompleto» que se confirman antes de crear (`lib/encomiendas/lectura/revisar-lineas.ts`).
- Piezas del mapa: pines, auto, líneas, barra de arriba, MODO PRUEBA, «Centrar» y «N cerca».
- Diferencias a propósito: la linterna en la nómina (de noche sin ella no se lee); sobre la cámara
  en vivo va la ficha «Foto N de 6» pero no la última foto (taparía lo que se encuadra); nombres
  de calle en Noto Sans (MapLibre no trae Manrope).

- Sección 4, Recorrer (P1–P8, P11, P12) y Editar/Nuevo pedido (P2, M3, M11): cabecera de la parada
  sin lápiz, foto y fichas sobre crema (también con la hoja cerrada), botones solo íconos,
  carrusel para varios pedidos en el punto (los botones van al que se ve; sale «Los 2 / Solo este»),
  salidas en tarjetas («Descartar por hoy», «Otro horario»), ruta del día con «Llamar» por fila y
  filas que se abren (P3, P12), cercanas arriba, aviso de deshacer, Editar y Nuevo pedido como hoja
  alta con filas de formulario, «Paquete» y nota, «¿Se cobra?» con «No se cobra» por defecto y sin
  guardar con un lugar en duda. Sin «Ingresar teléfono» ni el aviso ⚠ dos paradas antes en la parada.
- Alturas como antes (dueño, 2026-11-30): cerrada con la parada entera y abierta al 78 %; la alta
  solo con Editar/Nuevo pedido, Cargar guía y Cerrar día. Cerrar día pasó a hoja alta con la
  cabecera de D2 (cuadrado verde, fecha, «Día finalizado») y sin «Ahora no».
- Sección 5, Cerrar día (D1–D4, 01-12): «Ruta completada» en la cabecera de la hoja con las fichas
  sólidas y «Cerrar día · N» (los segundos del «Deshacer», 8 s: antes no se puede cerrar), que
  ahora abre «Día finalizado»; ya no se abre solo y tapaba D1. D2/D3: tarjetas de entregados y
  cobrado, tiempo en ruta con salida y última entrega (`_hooks/tiempo-en-ruta.ts`), no
  entregados con su cuadrado y ficha. «POR PAGAR por revisar» salió del cierre (dueño, 02-12:
  «solo generan ruido»). D4: pedido fuera de la ruta y los dos botones.
  Diferencia a propósito: «Cerrar día» va en la cabecera y no al fondo, para alcanzarlo con la
  hoja cerrada. «Estadísticas del día anterior» lee primero hoy (si se cerró y borró hoy).
- Nómina física en terreno (01-12): escaneando, la ventana usa toda la altura (`VentanaHoja
  completa`: el recuadro de la cámara no pierde los 68 px de mapa); el destino sin número de una
  línea del barrido no pide «Destino incompleto» (`vistasDeNomina`: es lo impreso; al ubicarlo
  queda «⚠ solo la calle» y se resuelve en «Listo»); y lo confirmado no se pierde al sumar otra
  foto (`armarGuia` conserva `sinNumeroVisto`).
- Revisión completa (01-12): tres revisiones de código + ensayo de los seis pasos por CDP (56
  pedidos, modo prueba, sin proveedores). Arreglos sin botones nuevos: «Listo» se reabre una vez
  por apertura (tapaba la propuesta); «¿Se cobra?» manda con etiqueta; sugerencias de dirección
  cortadas; teléfono escrito que se perdía; OF mal leída del barrido que volvía; líneas editadas
  mientras se leían fotos; burbuja y carrusel; «N cerca» bajo la hoja; hoja trabada tras un toque;
  cierre que se reabría; tiempo en ruta tras corregir; tope sin `AbortSignal.any`.
- Dueño, 01-12 («veo botones como alucinaciones»): fuera todo botón o función agregada en la
  revisión («Reintentar ubicar», salir de «Listo» sin conexión, «Guardar sin ubicación», «Volver» y
  la X fuera de la APK, «Ir a Fotos») y el botón «Corregir con IA» de «Listo», «Por resolver» y
  «Pedidos fuera de la ruta» (no está en el diseño; la IA sigue corriendo sola al cargar). Queda
  abierto: sin conexión, una «Sin ubicar» no deja salir de «Listo» hasta que vuelva.
- Animaciones (dueño, 01-12, con las reglas de motion-studio: curva suave sin rebote, solo
  transform/opacity, cascada ≤ 0,5 s): Cargar guía y Cerrar día suben como hoja; la hoja cambia de
  altura con `--ease-llegada`; Editar/Nuevo pedido entra con un fundido corto; la parada siguiente
  entra desde la derecha; «Siguientes», no entregados y «N cerca» en cascada; la fila de la ruta se
  abre con `animate-expand`; en el cierre la barra se llena y los números cuentan (`useCuenta`).
  Todo en CSS (`globals.css`, `_componentes/movimiento.ts`), sin dependencias; se apaga con
  «reducir movimiento» y con la cámara encendida (`tema-dashund.css`).

- Sección 2, Optimizar ruta (O1–O7, 01-12): «Pedidos listos» con su número en el cuadrado y
  «✓ Todos ubicados»; el punto de partida a la vista en su tarjeta (antes plegado tras «Desde:»),
  con «Otra» y su campo (O6); «Agregar guía/pedido» en píldoras sin ícono; «Optimizando ruta» al
  detalle (O2). La propuesta (O3): cabecera blanca con el cuadrado de la ruta y el botón cuadrado
  de invertir (lleno si está invertida; «Orden invertido · +12,9 km» bajo el título), km y tiempo
  en dos tarjetas, lista en tarjeta con fichas suaves y aviso de horario arriba de la lista (O5);
  con alternativas, «Elegir ruta» con tarjetas de radio y sin las cifras (O4); la franja de lo que
  falta corregir en amarillo con botones centrados (O5); recogida, km y tiempo en la cabecera, y
  «¿Descartar?» con el basurero (O7). Diferencias a propósito: en O4 queda el botón de invertir
  (el diseño no lo trae ahí; es de la spec 024) y sale la línea del motivo de cada alternativa
  (su detalle ya lo dice). Recogida, «Centrar» vuelve a mostrar la ruta entera (`reencuadre`).
- Arreglos del recorrido (01-12): repartiendo, la propuesta de «Recalcular ruta» no se encuadraba
  (el relleno de la cámara de navegación quedaba en MapLibre y se sumaba al del encuadre); con la
  hoja abierta, lo último de su contenido quedaba bajo el borde de la pantalla y no se alcanzaba
  (el botón «Recalcular ruta»).
- Buscador (01-12, ver Comportamiento): recorrido en reparto (OF y dirección existentes, OF que no
  está → Nuevo pedido con la OF, Plus Code que no está → «Agregado · parada 4» y borrado después).
  En Cargar vehículo es el mismo campo, sin recorrer con un día en carga.
- Robustez (dueño, 01-12: «itera de nuevo para que quede robusta… no agregues nuevas
  funcionalidades ni botones»; tres revisores y arreglos sin botones nuevos):
  - Escáner en vivo: con la caja ya leída todavía a la vista, la nueva no se abría
    (`pasoDelCuadro(…, yaLeidas)`); la OF escrita a mano reabría su caja encima de otra
    (`ofEscritaVigente`); un error de la base salía como «no está en los pedidos de hoy» (y
    duplicaba al agregarlo); ✎ o «−1 bulto» tapaban la decisión de «otra dirección» y la cámara
    quedaba sin leer; ✎ y «−1 bulto» van al pedido de la tarjeta a la vista; «otra dirección» se
    ofrece aunque ya se haya pasado a otra caja; cerrar el escáner guarda lo firme de la etiqueta
    en curso; el total de bultos visto en un solo cuadro ya no va al pedido; «Ingresar OF» cierra
    la anterior con lo firme. Nómina: un doble toque o «Terminar» al prender dejaban un oyente de
    más o la cámara encendida. Clásico: «Buscar esta OF» no suma dos bultos con doble toque. La
    base del teléfono se reabre si Android la cierra (`idb.ts`, `onclose`).
  - «Listo» sin conexión se destraba solo: al volver la conexión, al volver a la pantalla o cada
    minuto con señal débil, los «Sin ubicar» se vuelven a ubicar (`useReubicarAlVolver`), sin
    pisar lo resuelto a mano (`ubicarCarga({ soloSiSigue })`) y a lo más una vez con conexión.
  - Ruta: la lejana mantenida sale de «Revisar antes de continuar» (`avisoLejana`); elegir otra
    alternativa ya no compite con «Usar esta ruta», la ✕ ni eliminar; tras invertir, otra
    alternativa parte de las de ARES.
  - Guía: el aviso de líneas de la nómina se rehace al sacar OF sobrantes; una línea abierta no
    salta de lugar al escribir; tras leer las fotos vuelve el visor; reabrir en «Listo» no borra
    el borrador de otra guía; la pantalla no se apaga ubicando.
  - Reparto y cierre: el carrusel vuelve al pedido que se veía tras una llamada o el bloqueo
    (antes el verde marcaba otro del mismo punto); cerrar un formulario abierto con la hoja
    cerrada la deja cerrada; otro «Nuevo pedido» con uno abierto lo arma de nuevo; «Cerrar día»
    no se habilita con el «Deshacer» de la última parada a la vista; la ficha roja no cuenta los
    de fuera de la ruta; el carrusel enfoca el último en pantallas anchas.
  - Decisiones del dueño (01-12): un código de la OF escrita a mano con su bulto se cuenta como
    otra caja (`esLaActual` en `pasoDelCuadro`; el clásico lleva el bulto leído a «Agregar como
    pedido»); lo que «Detener ubicación» dejó sin preguntar se reintenta solo
    (`ResumenCarga.sinIntentar`); el texto de un cuadro cuya OF impresa difiere en más de 2
    dígitos de la del código es de la caja vecina y no vota (`textoDeOtraCaja`). Las salidas y los
    horarios de la parada llevan «Volver» al final (dueño, 2026-12-02), también fuera de la APK.

- Sección 3, Cargar vehículo (C1–C12, 01-12): cabecera de la carga con el paquete en su cuadrado,
  la cuenta y la barra en lo blanco y los botones sobre crema (C1; C8 armado en rojo suave, sin
  borde); escáner en vivo con lo que se lee en blanco (C2) y, ya leída, la cabecera blanca con
  «✓ Leída» y las tarjetas sobre crema (C3: bultos con «−1 bulto», teléfono en mono con formato,
  POR PAGAR en la ficha amarilla); la OF fuera del día con su cuadrado ámbar y cada dato en su fila
  (C4); «otra dirección» con PARADA y OF arriba (C5); escribiendo la OF o el teléfono, la cámara en
  negro sin recuadro (C6, C10 con el +56 9 fijo); sin cámara, el recuadro punteado sobre fondo oscuro
  (C9); desde la parada, «Escanear etiqueta» con la ficha «Parada N» y, si es de otra, el número
  grande y «⚠ Otra parada» (C11). Clásico (C7): cabecera y pie blancos, tarjeta del destinatario,
  botones punteados; «Describir paquete» con las fichas de C12. Lo de abajo de la cámara salió a
  `panel-vivo.tsx` (A7). Recorrido en la ventana de prueba con un puente nativo falso por CDP (la app
  se cree APK y recibe cuadros inventados): C1–C12 salvo la foto de la etiqueta (solo APK).
  Diferencias a propósito: sin «Seguir escaneando» en
  C11 (en vivo la lectura sigue sola) y la lista «Faltan» de C1/C8 es el buscador (dueño, 01-12).
- Escáner de Google fuera (dueño, 02-12: «ese escaner quiero eliminarlo por completo, me gusta mucho
  más el otro»): se borraron el clásico (C7, `escanear-etiqueta.tsx`, `resultado-escaneo.tsx`: foto
  de la etiqueta, texto pegado de Google Lens, «Describir paquete»), `lib/nativo/escaner.ts`, la
  casilla de Diagnóstico y su «Probar escáner». Queda solo el escáner en vivo. C9 sin «Usar escáner
  de Google»: «Ingresar OF» pasa a botón principal, y la cámara no se vuelve a pedir al cerrar el
  teclado (fallaría y taparía la OF escrita; `use-camara-viva.ts`). El plugin nativo
  (`@capacitor-mlkit/barcode-scanning`) sigue en la APK hasta decidir si sale en la 1.17.0.
- «Casi listo» (dueño, 02-12: «siguientes se ve arriba de lo que sale abajo»; «Deshacer carga»
  ocupaba espacio): «Siguientes», anclado con dos o más, llega hasta el pie (antes quedaba 16 px
  arriba y la tarjeta se asomaba por debajo) y muestra fila y media, el resto con scroll, para no
  tapar las opciones de la tarjeta. «Deshacer carga» salió: con direcciones por resolver, la ✕ (y
  atrás) pregunta «¿Borrar los N pedidos de esta carga?» y «Borrar» vuelve a las líneas leídas,
  como el botón. Sin pendientes, la ✕ cierra como antes; reabierta en «Listo» (sin carga), sigue
  sin cerrarse.
- «Agregar como pedido» robusto (dueño, 02-12: «si no se ubicaba la dirección no se podía
  guardar»): el paquete en la mano entra Sin ubicar si ningún mapa conoce la dirección o no hay
  conexión (a «Pedidos fuera de la ruta», con bulto y foto); con lugares, se elige. Guardado o
  cerrado, vuelve al escáner con el aviso arriba del panel (verde «Pedido agregado»; amarillo
  «Agregado sin ubicar: Sin conexión» o «No aparece en el mapa», sin los avisos del teléfono:
  dueño, 02-12, «mucho texto») hasta leer otra etiqueta.
- Formulario del pedido (dueño, 02-12: los subtítulos en mayúsculas grises «se ven muy
  inteligencia artificial»): títulos en frase y oscuros («Destinatario», «Entrega», «Cobro») con
  una línea en surco hasta el borde (`TituloSeccion`, fila-campo.tsx); el campo del nombre pasa a
  «Nombre». Cobro con dos opciones, «No se cobra» (por defecto a mano) y «Por pagar», sin «Por revisar»;
  con una etiqueta escaneada se guarda lo leído, también «sin leer» si no se tocó (dueño, 02-12);
  un pedido de la guía con el cobro sin leer no muestra ninguna elegida hasta que se toque. Los
  demás títulos en mayúsculas de la app (`SECCION`: «Siguientes», «Estadísticas de hoy»…) no se
  tocaron.
- «No se entrega» (P4; dueño, 02-12: «el mismo problema de tener diseño muy IA»): «Resultado de la
  parada» y «Solicitó otro horario» con `TituloSeccion`, y cada salida solo con su nombre, sin la
  consecuencia debajo («Se reintenta más tarde.», «Sin más intentos hoy», «Elegir bloque horario»;
  ahora en la Ayuda). La burbuja comparte los botones: también sin la línea de abajo. Al final,
  «Volver» (secundario, con flecha) regresa a la parada; desde los horarios, a las salidas.
- Resumen del carril (dibujo del dueño, 02-12): ✓ entregadas, ↻ dejadas como pendiente y ✕ no
  entregadas, una bajo otra; tras una raya, el total en grande con «paradas» debajo. El ↻ cuenta
  las de la ruta con `Pedido.postergado` aún pendientes: la marca la pone `dejarParaMasTarde`,
  editar no la quita y el «Deshacer» la devuelve como estaba (`Reorden.postergadoAntes`). Campo
  opcional, sin índice: no sube la versión de IndexedDB.
- Cierre de parada (dueño, 02-12: «dopamina al conductor»; elegido en la maqueta
  https://claude.ai/artifact/Hbw5CY7hM1uA1PuaEA3LS5): sello que rebota (✓ verde con ondas, ↻ ámbar
  que gira, ✕ roja que se sacude), la cifra del resumen salta con «+1» y suena la marimba
  (entregado sube, pendiente «toc-toc», descartado dos notas que bajan). Narrador (APK 1.18.0,
  `NarradorPlugin`): «{dirección} para {nombre}» a 1,25, solo con voces instaladas; se
  enciende y se elige la voz en Accesibilidad. En modo prueba el carril baja bajo la cinta.
- Robustez (dueño, 02-12: «itera la aplicación para que quede lo más robusta posible»; tres revisores):
  «Centrar» ya no se apaga solo tras un arrastre con inercia y el doble toque acerca siguiendo; un
  pedido Sin ubicar se puede corregir (queda «Sigue sin ubicar» si no aparece); un formulario
  cerrado mientras ubicaba no guarda; las sugerencias de la dirección anterior no se eligen con
  Enter; atrás no esconde el cierre de un día anterior; el narrador calla en una llamada y con
  «Deshacer», y usa solo voces instaladas.
- «Centrar» robusto (dueño, 02-12: «si tienes centrar no puedes hacer zoom ni moverte»): cada
  easeTo de MapLibre corta el gesto en curso y la cámara lo llamaba con cada lectura del GPS; solo
  se protegía el dedo. Ahora cualquier gesto (arrastrar, pellizcar, rueda, doble toque) suelta
  «Centrar» y el mapa queda donde lo deja (`movestart`/`moveend` con evento original y la rueda
  desde el navegador: MapLibre espera 40 ms el primer giro y avisa sin el evento); con el mapa en
  la mano (dedo, mouse o rueda) la cámara espera (`_mapa/gestos.ts`); tocar «Centrar» siempre
  vuelve a entrar. El pellizco ya no se queda siguiendo con zoom propio. Probado en Chrome con
  rueda, mouse, dedo y pellizco, también recién abierta la app. El aviso del formulario se lleva a la vista y las
  opciones de lugar ya no se salen por la derecha (`grid-cols-1`). «Salía la anterior» (el
  formulario de la caja de antes) ya estaba arreglado desde el 01-12 (`NuevoDesde.vez`).

- Robustez en el V2430 (dueño, 2026-12-03: «iterar para saber si la app en el móvil está robusta»,
  sin escáneres): APK de prueba 1.16.0 y 1.18.0, 56 pedidos de punta a punta. Pasa: matar y
  reabrir en cada paso, HOME, atrás, doble toque, día anterior, burbuja (3/3), memoria estable.
  Arreglos: abrir en frío sin conexión (`sin-senal.html` reintenta sola con `errorPath ?volver=`;
  sin copia, `sw.js` responde «Sin conexión» con «Reintentar»; APK 1.18.0); el worker del mapa
  desde la copia (`lib/geo/worker-mapa.ts`: sin conexión no dibujaba ni la línea); `sw.js` no guarda
  redirecciones de Next y un 5xx no tapa la copia; GPS negado en la APK manda a los ajustes de la
  app. Lo que queda, en `specs/README.md` («Ensayo de robustez»). En la APK, con la cámara en vivo,
  la sombra que pinta el fondo alrededor del hueco tapaba el título del paso y el selector «Foto de
  la guía · Nómina física» (en Chrome no hay hueco y se veían): van en una capa por encima.
  Escribiendo en la tarjeta de «Casi listo», «Siguientes» se esconde (con el teclado abierto tapaba
  el campo; `_hooks/use-escribiendo.ts`). Enfoque (APK 1.18.0): la nómina tiene cuatro modos en
  Diagnóstico (continuo, video, fijo, al centro). Por defecto «video» (CONTINUOUS_VIDEO): medido
  frente al monitor con el texto conocido, 3,0–5,1 renglones idénticos por cuadro (promedio 4,0);
  «fijo» llega a 7,9 pero cae a 2,2 si congela en mal momento, y con pantallas y el teléfono en la
  mano la distancia cambia todo el tiempo (dueño, 03-12). «Fijo» quedó: continuo de video, congela
  a la distancia medida del lente (no en AUTO: el V2430 lo movía a reposo) cuando el cuadro lee casi
  tanto como el mejor reciente, y suelta si la lectura cae. Cada cuadro trae `focoFijo`. «Al centro» (enfocar con disparo y quedarse) dejaba todo borroso. En la etiqueta el
  reenfoque se espacia 2,5 → 5 → 10 s mientras no lee nada. Con la cámara en «Cargar guía» arriba
  de la hoja se ve el mapa (`camara-mapa`), y escaneando la nómina sale el selector de modo.
  «Pega el texto de la guía» lleva «Volver» (y atrás de Android) a la cámara (dueño, 03-12: el borrador
  guarda el paso y la ventana se abría ahí sin salida; tocar «Fotos», el paso actual, no hacía nada).
  El nombre se corrige con ✎ en el escáner, como el teléfono (dueño, 03-12: «el nombre igual debería
  poder editarse»): `Pedido.nombreAMano` (opcional, sin versión de base), ninguna lectura lo pisa;
  también al cambiarlo en el formulario. La lista de C10 pasó a ser la tarjeta del escáner, leyendo
  y leída (dueño, 03-12: «que la pantalla de edición sea la principal, no se carga otra página y
  ganamos en diseño»; maqueta elegida): cabecera con el cuadrado, «PARADA · DE N», OF y ficha; filas
  Destinatario, Teléfono, Pago y Bultos; ✎ en la fila del nombre o del teléfono la edita ahí mismo
  y se vuelve ✓ (guardar; también el ✓ del teclado; atrás la suelta). Nada se esconde ni se mueve
  (dueño, 03-12: «la edición debería hacerse en la misma»): el recuadro queda con «Cámara en pausa»
  (con el teclado y la cámara viva ARES se traba) y, si no cabe, la tarjeta se desplaza. Reemplaza
  C2 (blanco) y C3.
  Escáner (dueño, 03-12, con las fotos de prueba): «se encontró la OF pero luego me decía que no
  existía una OF inventada»: un solo cuadro con el código mal leído abría otra caja. Ahora una caja
  nueva se abre con su código igual en 2 cuadros, 3 si se parece a otro visto hace poco (su texto
  vota mientras tanto); simulado con 1 de cada 20 cuadros mal leídos: 349 OF inventadas → 0, el
  resto igual. F04 (Dagoway, código chico en etiqueta ancha) y F05 (ML Kit lee «JESTINATARIO») no
  sacaban nombre ni teléfono: el recorte mide al menos el ancho de los renglones aceptados y las
  claves largas con 1–2 letras mal se reconocen (`claves-mal-leidas.ts`). Falta probarlo con la
  cámara frente a las fotos.
  Robustez (dueño, 03-12: «itera para que todos los cambios queden lo más robustos posible», tres
  revisores): la clave mal leída se corrige antes de ordenar las dos columnas (salía el remitente);
  la mala lectura que se confirma no junta votos del texto de otra caja vista; el cuadro con un
  código sin confirmar no vota por la caja en curso; la caja nueva se abre al confirmarse si se vio
  sin la en curso; el giro se decide con la caja que espera; `ensanchar` no mete otra cabecera; la
  cuenta se reinicia al prender la cámara. Simulador: igual o mejor en todo frente a `30e595f`.
  En Android, el enfoque de la nómina ya no queda pegado a la cámara para las etiquetas
  (`clearCaptureRequestOptions`). Tarjeta: un toque al ✎ que cae en el ✓ no guarda; lo corregido se
  ve también cuando el pedido vuelve en otra lectura; la hoja se achica con el teclado; el nombre sin
  autocorrector. Cargar guía: el texto pegado cuenta al cerrar en cualquier paso, «Volver» prende el
  visor con el teclado ya abajo y «Siguientes» vuelve al bajar el teclado con atrás.

## Falta
- P10: el tramo abandonado en gris punteado (pide partir `pantalla.tsx`, que está en 400 líneas).
- Sección 2 sin recorrer con datos: «Pedidos listos» (O1, pide un día sin ruta), alternativas (O4)
  y lejana/horario (O5); se recorrió desde «Recalcular ruta» en un día en reparto.
- P9 (burbuja, Android) y sección 6.
- Nota de la nómina (V2G5): la foto del pedido al confirmar su OF y la cámara completa. La foto en
  alta baja los cuadros a 720×960 (por eso va `captura: false`) y mostrar el cuadro completo en el
  recuadro es de la parte Android: decide el dueño.
- Secciones 6 y 7. La sección 3 en el V2430 con etiquetas reales (el panel en vivo se vio en Chrome).
