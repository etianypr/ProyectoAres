# Clases: modelo esencial

Vista mínima del modelo (2026-10-24: specs 008 a 013 y la APK de la 015): solo las entidades, estados y módulos
que deciden el comportamiento. Campos secundarios, helpers y tipos de UI quedan fuera; el
detalle está en el archivo citado. Fuente canónica junto a `docs/ARQUITECTURA.md`
(constitución VI): cambiar un tipo o módulo de acá actualiza este archivo en el mismo cambio.

Leyenda: `<<store x>>` IndexedDB del teléfono · `<<tabla x>>` Postgres · línea punteada =
flujo o efecto (no es clave foránea) · `·` separa campos de una misma línea.

## 0. Glosario

Un nombre por concepto, el mismo en el diagrama, el código y la pantalla (spec 011). Las tablas
de la base conservan sus nombres viejos hasta la spec 002 (equivalencias en
`docs/ARQUITECTURA.md`).

| Concepto | Nombre |
|---|---|
| Día de trabajo de un conductor | `DiaTrabajo` (en pantalla: "día") · resumen: `ResumenDia` |
| Paquete a entregar ese día | `Pedido` (`telefonoAMano` y `nombreAMano`: el teléfono o el nombre los escribió el conductor; ninguna lectura de etiqueta los pisa. `postergado`: se dejó con «Dejar como pendiente», lo cuenta el ↻ del carril mientras siga pendiente) |
| Orden de visita y trazado del día | `Ruta` (`orden`, `trazado`, `tramos`, `inicio`, `inicioReparto`, `cierre`, `partida`) · un tramo por parada: `TramoDelDia` |
| Paso del día del conductor (cabecera de la hoja, spec 027) | `Paso`: `guia` · `resolver` · `ruta` · `carga` · `reparto` · `cierre` (solo pantalla) |
| Lo que hace dudar de un pedido (⚠) | `ProblemaPedido` (`TipoProblema`): el deducido (sin ubicar) y los guardados en `Pedido.problemas` como `ProblemaGuardado` (calle repetida y solo la calle con sus `OpcionLugar`, lejana, horario; specs 022 y 049). No son ⚠: la OF de otro largo o sin OF, la etiqueta con otra dirección (`Pedido.direccionEtiqueta`, una oferta), el paquete fuera de la guía ni «Aproximada» (ya no existe) |
| Pedido dentro de la ruta, con su número | `Parada` (solo pantalla) |
| Cómo terminó la visita · la llamada | `Pedido.resultado`: entregado o no entregado · `Pedido.llamada`: `ResultadoLlamada` |
| Lo que dijo el receptor | `Pedido.disponibilidad` |
| Aviso de WhatsApp (uno por pedido, con su estado) | `Pedido.aviso`; en el servidor, copia temporal `Aviso` |
| Hecho que cuenta para el pago | `ActividadPorEnviar` (teléfono) → `Actividad` (servidor) |
| Lo que valió el día · tarifa vigente · tarifa de un día | `PagoDelDia` · `ReglaDePago` · `TarifaDelDia` |
| Avisos en la pantalla del conductor | `Notificacion` |
| Conductor | `Conductor` (tabla `conductores`, rol `conductor`; spec 002, migración 0006) |

**Nombres en pantalla** (lenguaje de pantalla, 2026-11-15; regla en `AGENTS.md`, «Convenciones»). El
código, los comentarios y las specs anteriores usan los de antes:

| Antes | Ahora |
|---|---|
| Armar la ruta · Rehacer la ruta · Armar igual | Optimizar ruta · Recalcular ruta · Optimizar ahora |
| Cargar la guía · Sumar otra guía · Agregar un pedido a mano | Cargar guía · Agregar guía · Agregar pedido manualmente |
| Barrer la nómina · Barrido de nómina · a medias · Terminar igual | Escanear nómina · Escaneo de nómina · sin completar · Terminar ahora |
| Cargar el auto · Salir a repartir · Salir igual | Cargar vehículo · Iniciar ruta · Iniciar de todos modos |
| Sumar a la ruta · Sumar N a la ruta | Agregar a la ruta · Agregar N a la ruta |
| Es así · Va igual · Hoy va acá | (salió con la 049) · Mantener en ruta · Usar esta ubicación |
| ¿Qué hacemos con esta parada? · Pidió otra hora · Teléfono a mano | Resultado de la parada · Solicitó otro horario · Ingresar teléfono |
| Cambió la dirección: Moverla · Seguir con esta | Dirección modificada: Reordenar parada · Mantener orden |
| SIN RUTA TODAVÍA · Agregarlo como pedido · Corregir / Escribir la OF | SIN RUTA ASIGNADA · Agregar como pedido · Corregir OF / Ingresar OF |
| Listo, borrar del teléfono · Sí, ya los separé · Cerrar el día | Confirmar y borrar datos · Sí, ya están separados · Cerrar día |
| Tus días · Tu día · Quedó sin cerrar | Días de trabajo · Estado del día · Sin cerrar |
| Sin señal · gasta cupo · Bajar · Prender la linterna | Sin conexión · consume cuota · Descargar · Encender linterna |
| Hola, (nombre) · sin pedidos | Sin pedidos para hoy (y la fecha) |

## 1. Modelo de datos

```mermaid
classDiagram
  direction LR
  namespace Telefono_IndexedDB {
    class Pedido {
      <<store pedidos>>
      id: UUIDv7
      fecha: día de trabajo
      nombre · telefono · direccion
      lat · lng
      of · referencia · fotoId
      bultos · porPagar · montoPorPagar · origenCarga
      disponibilidad · bloqueHorarioId
      llamada: ResultadoLlamada
      resultado: ResultadoVisita
      aviso: estado · codigo · intentos
      problemas: ProblemaGuardado[] (022)
    }
    class Ruta {
      <<store rutas>>
      fecha: clave del día
      orden: pedidoId[]
      trazado: Trazado
      tramos?: TramoDelDia[]
      inicio · cierre
      inicioReparto?: salió a repartir (027)
      partida: de dónde sale y adonde vuelve
    }
    class ActividadPorEnviar {
      <<store cola>>
      id: UUIDv7
      conductorId · fecha · hora
      tipo: TipoEvento
      retenidoHasta? · rechazado?
      borrar?: true (corrección: borra ese id)
    }
    class Foto {
      <<store fotos>>
      id · pedidoId · fecha
      blob: JPEG
    }
    class PropuestaGuardada {
      <<store propuestas>>
      fecha
      firma: los pendientes al guardarla
      datos: la propuesta, paradas como id y punto
    }
    class ResumenDia {
      <<store dias>>
      fecha: clave del día
      asignados · paradas
      entregadas · noEntregadas
      porPagar · aCobrar · cobrado
      porOrigen: conteo por origenCarga
      inicio · cierre
    }
  }
  namespace Servidor_Postgres {
    class Conductor {
      <<tabla conductores>>
      id · user_id
      nombre · activo
    }
    class Actividad {
      <<tabla encomienda_actividad>>
      id = ActividadPorEnviar.id
      conductor_id · fecha
      tipo · origen
    }
    class DiaTrabajo {
      <<tabla encomienda_jornadas>>
      conductor_id · fecha
      inicio · cerrada_en
    }
    class PagoDelDia {
      <<tabla encomienda_pagos>>
      conductor_id · fecha
      pedidos_entregados
      ingresos_totales · pago_total
      tarifa: TarifaDelDia
    }
    class ReglaDePago {
      <<tabla · una fila>>
      tipo_pago · valor_pago · valor_pedido
      monto_dia · meta · bono
    }
    class Aviso {
      <<tabla · copia temporal>>
      correlation_id = Pedido.aviso.codigo
      conductor_id · pedido_id_local · fecha
      estado: EstadoAviso
      respuesta_accion: AccionWhatsApp
    }
  }
  Ruta --> Pedido : orden
  Pedido ..> Aviso : aviso.codigo
  ActividadPorEnviar ..> Actividad : se envía, mismo id
  Pedido ..> ResumenDia : al cerrar el día se resume y se borra
  Pedido ..> Foto : fotoId
  Actividad "n" --> "1" Conductor
  DiaTrabajo "n" --> "1" Conductor
  PagoDelDia "n" --> "1" Conductor
  Actividad ..> PagoDelDia : trigger congela el día
  ReglaDePago ..> PagoDelDia : se copia como TarifaDelDia
```

Fuera del diagrama: `Perfil` (rol de acceso), `Empresa` (bloques horarios activos) y
facturación (`PeriodoFacturacion`, `IngresoReal`, prioridad baja). Todas
las tablas llevan `empresa_id` y RLS. Tipos de servidor: `src/types/db.ts`; del teléfono:
`src/lib/encomiendas/local/almacen/tipos.ts`.

| Dato | Dónde vive | Tipo |
|---|---|---|
| Destinatario, dirección, llamada, resultado y aviso | Teléfono · `pedidos` (un pedido = un día; se borra al cerrarlo) | `Pedido` |
| Orden de visita y trazado | Teléfono · `rutas` (una fila por día; se borra al cerrarlo) | `Ruta` |
| Cifras de un día ya borrado | Teléfono · `dias` (sobrevive) | `ResumenDia` |
| Foto del paquete | Teléfono · `fotos` (se borra al cerrarse el pedido y con el día) | `Foto` |
| Ruta propuesta sin aceptar | Teléfono · `propuestas` (una por día; se borra al usarla o descartarla y con el día) | `PropuestaGuardada` |
| Calle aprendida (spec 044): escrita → oficial, sin número de casa | Teléfono · `callesAprendidas` (v8, no se borra con el día) ↔ Supabase `encomienda_calles_aprendidas` (0009) | `CalleAprendida` (`local/almacen/tipos.ts`) · `CalleAprendidaFila` (`types/db.ts`); `geocoding/aprendidas.ts` (memoria, `conCalleAprendida`, `aprenderCalle`) y `local/calles-aprendidas.ts` (sincronizar, `aprenderDeCorreccion`) |
| Guía leída sin crear los pedidos | Teléfono · `borradoresGuia` (una por día; se borra al crear, al descartar y con el día) | `BorradorGuia` (con `barrido?: BarridoGuardado`, los votos del barrido de la nómina en curso, spec 034; desde la 036 traen también el reloj del barrido, los bultos y qué fila de OF salió debajo de cuál, y las líneas sus `bultos`) |
| Corrección de la IA sin confirmar | Teléfono · `pedidos` (campo opcional; se quita al confirmar o cambiar la dirección) | `Pedido.propuestaIA` |
| Hecho de entregar u omitir | Teléfono · `cola` → Postgres (mismo id) | `ActividadPorEnviar` → `Actividad` |
| Aviso esperando respuesta | Postgres, máx. 72 h (solo código, estado y respuesta) | `Aviso` |
| Inicio y cierre del día | Postgres | `DiaTrabajo` |
| Pago del día (lo escribe un trigger) | Postgres | `PagoDelDia` + `TarifaDelDia` |
| Regla de pago vigente | Postgres, una fila | `ReglaDePago` |
| Si se llamó (hora de la primera llamada; desde el 2026-11-06 no se anota si contestó ni se lee el registro de llamadas) | Teléfono · `pedidos` | `Pedido.horaLlamada` (`Pedido.llamada` queda en los guardados antes) |

## 2. Estados

```mermaid
stateDiagram-v2
  direction LR
  state "Pedido · resultado" as Resultado {
    [*] --> pendiente
    pendiente --> entregado : Pedido finalizado
    pendiente --> no_entregado : No entregado o pidió Mañana
    pendiente --> pendiente : Dejar como pendiente, al final
    entregado --> [*]
    no_entregado --> [*] : se tacha por hoy
  }
  state "Pedido · aviso" as AvisoE {
    [*] --> sin_enviar
    sin_enviar --> enviado : al confirmar la ruta
    sin_enviar --> fallido : no salió
    fallido --> enviado : reintento, máximo 3
    enviado --> respondido : tocó un botón
    state "pendiente" as sin_enviar
  }
  state "Pedido · disponibilidad" as Dispo {
    [*] --> pendiente_respuesta
    pendiente_respuesta --> confirmado : Sí, estaré
    pendiente_respuesta --> horario_indicado : Otro horario y bloque
    pendiente_respuesta --> manana : Mañana
  }
```

Un pedido es de **un solo día** (spec 009). El resultado es **entregado o no entregado**, sin
motivo (spec 012): lo no entregado se tacha por hoy y, si vuelve a salir, se escanea de nuevo.
"Dejar como pendiente" no cierra: manda la parada al final de la ruta. `tipoEventoDe` traduce
el resultado al evento: `entregado` → `entrega`; `no_entregado` → `omision`. Lo guardado
antes (No morador, sin respuesta, rechazo, `omitido`) se lee como `no_entregado` (`alDia`).

El aviso es **uno por pedido** y su estado dice en qué va: pendiente → enviado → respondido, o
fallido con hasta 3 reintentos (spec 011). Vive en el pedido; el servidor guarda una copia
temporal solo mientras espera la respuesta, porque Meta la entrega al servidor.

El aviso sale al confirmar la ruta (spec 010). Reglas de `registrarDisponibilidad`: cada
mensaje se aplica una vez; lo cerrado no se reabre; **Mañana** cierra el pedido como no entregado
con su evento; `HORARIO` sin bloque no cambia nada y dispara la lista de bloques. Mañana o un
bloque reordenan la ruta en curso (`replanificarRuta`): lo cerrado primero, lo sin horario en
su orden, lo con horario donde la llegada estimada cae en su bloque (`planificar.ts`); cada
cambio llega como notificación al conductor.

**Armado de la ruta (spec 017).** La matriz de metros por calle se pide a OpenRouteService
(desde 2026-10-30; antes Mapbox, que cobra pasado lo gratis y no tiene tope de gasto) por
bloques de ≤ 3.500 pares (`matrizCalles`; un día de 67 puntos son 2 de las 500 consultas gratis
del día): cada par queda en memoria el día entero (no en el teléfono: son puntos de
destinatarios) y un pedido más pide solo su fila y su columna. Sin clave, sin consultas en el
día (ORS contesta 429; nunca cobra) o sin red, se ordena en línea recta con aviso. Un par sin camino vale línea recta × 1,3 + 20 km, nunca infinito.
"Respeta horarios" sale del optimizador con horarios (`optimizarConHorarios`: metros + 2000 por
minuto fuera de bloque + 50 por minuto de espera + 5000 por minuto pasadas las 18:00, con el
mismo reloj de `planificar.ts`), que corre por partes para no congelar la pantalla
(`optimizarSinCongelar`). Se sale a las 8:00 como muy temprano. Con la ruta andando,
"Dejar como pendiente" (`dejarParaMasTarde`) y un pedido tardío (`sumarALaRuta`) entran donde
menos alargan (`lugarParaReintentar`, `lugarMasBarato`) sin rehacer la ruta. Deshacer vuelve el
pedido a `pendiente` dentro de la ventana de retención.

Una parada lejos de todas (más de 2 km de la más cercana y más de 4 km de desvío) sale avisada en la
propuesta con lo que suma (`paradasLejanas`, `generar-ruta/lejanas.ts`): en terreno, un punto en la mitad
de una calle de 5 km sumaba 15,8 km a una ruta de 56.

En pasajes y calles residenciales no se da la vuelta (terreno 2026-10-29, `geo/ors/vuelta.ts`): la
ruta por calles los pasa de frente (ORS: ese pedazo se vuelve a pedir con `continue_straight`, spec 019) y devuelve, por punto, la clase de la calle, su dirección y lo que
costó (`CalleDelPunto`). Con eso `ordenarConSentido` (`generar-ruta/sentido.ts`) vuelve a ordenar "la
más corta" cobrando entrar y salir por el mismo extremo (`Penalizacion` en `orden-paradas/costo.ts`,
simétrica; las jugadas la calculan solo donde cambian vecinos) y se queda con la que mide menos por
calles. En la prueba de 66 paradas (48 en calle estrecha): 42,77 → 42,58 km.

**Ruta con rumbo** (spec 031, dueño 2026-11-12): lo de arriba quedó como respaldo. En el camino
normal las distancias salen de la red propia (`geo/red/`): `Red` (grafo.ts) son nodos, aristas y ARCOS
(una arista en un sentido); `caminos.ts` busca de arco en arco con las reglas de giro; un `Lugar` es un
punto pegado a su arista (`pegar.ts`) y sus ESTADOS son los sentidos en que el auto puede pasar por
ella (uno si la calle es de un sentido; la central no tiene). `MatrizConRumbo` mide de estado a estado.
`DiaConRumbo`/`RutaConRumbo` (`orden-paradas/con-rumbo.ts`) son el día y la ruta para la búsqueda: el
orden y el estado de cada parada; `mejoresEstados` da el mejor sentido para un orden, `exactoConRumbo`
el óptimo hasta 13 paradas y `buscarConRumbo` lo demás (jugadas por vecinas y sacudidas).
`generar-ruta/red-del-dia.ts` (`RedDelDia`) lo une al armado y `geo/ruta-por-calles.ts` dibuja con la
misma red. Una parada dentro de un condominio se entrega en su entrada (`entregaEn`,
`geo/red/entrada.ts`; dueño, 2026-11-12 y 2026-12-03). La casa está dentro si su dirección lo dice
(`esDireccionDeCondominio`, en `geocoding/consulta.ts`) y su calle interna queda hasta 20 m más lejos
que la pública, o si, sin decirlo, su calle interna queda igual de cerca que la pública. Calle interna
(`esInterna`) es la privada, el pasaje de estacionamiento sin nombre y la entrada de auto; un pasaje
abierto con nombre, como Mosa, es calle. La entrada es, de las salidas a una calle pública, la más
cercana por dentro que tiene portón en el mapa o, si ninguna lo tiene, la más cercana; la parada
queda en esa calle pública. Como la dirección decide si es un condominio, las paradas viajan como
`PuntoDeEntrega` (punto y dirección, `puntoDeEntrega`) al armar la ruta (`prepararRedDelDia`), al
dibujarla (`rutaPorCalles`), al navegar (`destinoParaNavegar`: Google Maps va a la entrada), al trazar
desde el auto (`trazarDesdeElAuto`) y al medir con la ruta andando (`metrosPorLaRed`,
`metrosEnMemoria`). Fuera de un condominio, la parada queda en la calle que nombra su dirección si
pasa a ≤ 60 m (terreno 2026-12-03): `Red.nombres`/`Red.nombreDe` traen el nombre de cada tramo
(`grafo.ts`), `callesDeLaDireccion` y `nombresDeLasCalles` (`geo/red/nombres.ts`) dicen cuáles son, y
`Entrega.destino` es adónde va Google Maps (la entrada, o ese punto de la calle si la más cercana es
otra). Las memorias de `entregaEn` y `metrosPorLaRed` guardan el punto, si dice condominio y las
calles que nombra (`claveDeEntrega`), y se olvidan al cerrar el día (`olvidarEntregas`); a ORS va solo
el punto. Medido: ruta real de 87 paradas, 42,1 km con el orden de antes y 41,4 con el nuevo; el
armado entero, 2,5–3,5 s en el PC y sin red. Un lugar se pega solo a la parte conexa (`geo/red/conexa.ts`:
`arcoConexo`, `aristaConexa`, `sentidosDePaso`, la componente fuerte mayor sobre arcos con las reglas de
`giro`), y devolverse por el bandejón de una avenida cuesta como una U (`geo/red/bandejon.ts`, lo cobra
`buscar` mirando el arco anterior). `geo/punto-de-paso.ts` saca de la línea guardada (`Ruta.trazado` y
`tramos`) el punto de paso que va a Google Maps con el destino (`pasoHacia`), y `contarVueltasEnU`
(`geo/trazado.ts`) mide la línea (Diagnóstico, `npm run medir`).

**Sin reglas de barrio ni de sector** (spec 030, dueño 2026-11-12): el orden se decide con el costo
solo (`matrizOrden = costo` en `generar-ruta/index.ts`). `zonas.ts` se borró (lo de abajo es historia). `geo/sectores-arica.ts` trae los siete sectores del plano municipal y `sectorDe(punto)`:
no entran al orden; son para decir el sector de cada bulto al escanear.

**Cada zona una sola vez, hasta el 2026-11-12** (criterio del dueño, terreno 2026-10-29; `generar-ruta/zonas.ts`, borrado): agrupaba las
paradas en zonas por distancia por calle (enlace promedio, `ZONA_M` = 900 m) y el orden se decide con
`matrizPorZonas`, que cobra 3 km por cada cambio de zona; los km, tiempos y avisos siguen con la matriz
real. En la prueba de 66 paradas: 17 zonas, 0 repetidas (sin zonas, 2), 38,71 km en vez de 37,00 por
calles (+4,6 %, +4 min).

**Los bultos fuera antes** (spec 024, dueño 2026-11-07): sobre el orden de menos km,
`adelantarBultos` (`orden-paradas/descarga.ts`) baja la espera de los bultos en el auto (lo manejado
hasta su parada más 4 min por parada anterior, por bulto) moviendo barrios enteros, tramos y paradas,
solo si no maneja más de 1 % (`TOLERANCIA_DESCARGA`), no paga más cambios de zona ni vueltas, y cada
metro de más saca los bultos en promedio un metro antes. Corre en cada orden de las estrategias y
otra vez en `ordenarConSentido` (si no, ordenar por km lo deshace). Los bultos son `Pedido.bultos`
(salen al escanear), o 1 por pedido. Simulado en 16 días de 60–100 paradas: 3 bajan la espera 5–10 %
(~5 bultos menos a las 2 h) por +0,3 a +0,6 % de km; los demás quedan igual.

**El costo del orden** (spec 024, dueño 2026-11-08): el orden ya no es el de menos km sino el que
menos cuesta en plata, el km a $130 y la hora al volante a $6.000 (`generar-ruta/pesos.ts`). La matriz
de ORS trae los segundos en la misma consulta (`MatrizCalles.segundos`) y `matrizDeCosto` suma metros
más tiempo (1 s ≈ 12,8 m) y lo escala al promedio de los metros, así que las zonas y las vueltas siguen
pesando lo mismo; sin tiempos es la de siempre. Las zonas salen de los metros. Como la búsqueda sola
variaba ±1 %, el mejor orden por metros entra como un arranque más (`arranquePorMetros` en
`ordenarParadas`): nunca sale más caro que él. `Alternativa.costoEstimado` elige la recomendada
(`elegirUtiles`) y `ordenarConSentido` se queda con el trazado más barato. La pasada de los bultos
mide la tolerancia en km y en costo (`Descarga.base`). Medido en 3 días simulados de 80 paradas con la
matriz real: −1,5 % de tiempo, −1 % de plata y los mismos km. «La más corta» pasó a «La más económica».

**Sin trazado, ¿por qué?** (spec 024): `postOrs` anota la falla (`ultimaFallaOrs`): `cupo` si ORS
contestó 429/403, o si no contestó y ARES sí (el 403 llega sin CORS y parece un corte; se pregunta con
un HEAD sin datos a `/api/geocodificar`); `sin_senal` si no hay red. Va en
`PropuestaRuta.motivoSinTrazado` y el aviso sale de `avisoSinTrazado` (`generar-ruta/avisos.ts`).
`consultasOrsDeHoy` cuenta matrices y trazados del día en `localStorage` (solo números), para
Diagnóstico.

**Invertir orden de ruta** (spec 024): `invertirOrden` (`generar-ruta/invertir.ts`) da vuelta la
propuesta y guarda la de ARES en `PropuestaRuta.deAres` (y la invertida ya dibujada en `alReves`; las
dos solo en memoria): ir y volver pide un trazado. `esperaTrazado` marca que falta el del orden nuevo.
Al revés mide distinto por los sentidos únicos (día de 53 paradas: +2,8 km); los horarios se vuelven a
medir con la matriz en memoria.

Partiendo de "Mi ubicación" u otra dirección, la ruta termina igual en la central (terreno
2026-10-29: repasar lo pendiente y volver): `calcularRutaLocal(fecha, inicio, fin)`, `PropuestaRuta.llegada`,
y la columna 0 de la matriz pasa a ser la distancia HASTA la central, así que todo lo que cuenta
"volver a la base" cuenta volver a la central sin tocar el optimizador; `Ruta.partida` guarda la
central. "Dejar como pendiente" decide dónde reintentar con las distancias por calle que ya están en
memoria (`metrosEnMemoria`): simulado en una ruta de 66 paradas, el reintento sale 0,8 a 1,5 km más
corto por día, y reintentar en el camino gana a juntar todo en un repaso final (5 % de fallas: 6,1
contra 9,1 km; 10 %: 10,6 contra 12,5 km). Anticipar el repaso en el orden no conviene (46,3 → 47,1 km).

La ruta del día es **cerrada** (terreno 2026-10-28): termina donde empezó, en la central de carga.
El optimizador trata el final como un punto más (`FIN` en `orden-paradas/costo.ts`: 0 en una ruta
abierta, volver a la base en una cerrada), la matriz pide también la vuelta a la partida, el
trazado la dibuja (km y reloj la incluyen) y `Ruta.partida` la guarda para que sumar un pedido
tarde también la cuente (`vueltaEstimada`). Si los dos sentidos miden lo mismo, se arranca por la
parada más cercana.

## 3. Módulos

```mermaid
flowchart LR
  subgraph UI["Pantallas"]
    panel["(app) panel<br/>páginas · server actions"]
    conductor["(conductor) PWA<br/>use-dia-trabajo"]
  end
  subgraph Dominio["Dominio puro, sin E/S"]
    catalogos["catalogos"]
    estados["estados"]
    pago["pago"]
    contrato["contrato-whatsapp"]
    coord["geo/coordenada"]
  end
  subgraph Telefono["Teléfono"]
    almacen["almacen/"]
    idb["idb · tipado por store"]
    generar["generar-ruta · selector de 3<br/>matriz por bloques · optimizador con horarios"]
    planificar["planificar · llegada estimada"]
    replan["replanificar · sumar-a-ruta<br/>ruta en curso"]
    enviar["enviar"]
    wsl["sincronizar-whatsapp"]
    rutas["geo: trazado · geocoding · ors · acceso · teselas · plus-code<br/>rutas/orden-paradas"]
  end
  subgraph Nativo["APK · lib/nativo"]
    nat["entorno · telefono · escaner · escaner-vivo · burbuja"]
    llamada["llamada · version (puras)"]
    plugin["android/: plugin Telefono · plugin Burbuja · plugin EscanerVivo"]
  end
  subgraph Servidor["Servidor"]
    api["api/whatsapp<br/>send · status · webhook"]
    supa["supabase · Database"]
    pg[("Postgres · RLS · triggers")]
  end
  subgraph Externos["Externos"]
    mapbox["ORS · Google · OSM · OpenFreeMap"]
    meta["Meta WhatsApp"]
  end
  panel --> pago
  panel --> supa
  conductor --> almacen
  conductor --> generar
  conductor --> enviar
  conductor --> wsl
  conductor --> estados
  almacen --> idb
  almacen --> estados
  generar --> almacen
  generar --> planificar
  generar --> rutas
  conductor --> replan
  conductor --> nat
  conductor --> llamada
  nat --> plugin
  replan --> planificar
  replan --> almacen
  rutas --> coord
  rutas --> mapbox
  enviar --> almacen
  enviar --> supa
  wsl --> almacen
  wsl --> contrato
  api --> contrato
  api --> supa
  api --> meta
  supa --> pg
  estados --> catalogos
  pago --> catalogos
```

Reglas de dependencia: el dominio puro no hace E/S; solo `almacen/` toca `idb`; el teléfono
y `/api/whatsapp` comparten `contrato-whatsapp.ts`; toda consulta a Supabase va tipada por
`Database`, sin casts; solo `lib/nativo/` importa `@capacitor/*` y ningún archivo de servidor
lo usa.

## 4. Dónde está cada cosa

| Concepto | Archivo (`src/lib/…` salvo indicación) |
|---|---|
| Listas cerradas: evento, origen, pago, disponibilidad, WhatsApp; `esClave` | `encomiendas/catalogos.ts` |
| Reglas: `tipoEventoDe`, `resultadoCerrado`, `estaConfirmado`, `respuestaDeAccion` | `encomiendas/estados.ts` |
| Botones y payload: orden `CONFIRMAR · MANANA · HORARIO`, `leerAccion` (RECHAZAR legado → MANANA) | `encomiendas/catalogos.ts`, `encomiendas/config.ts` |
| Llegada estimada y lugar de un pedido con horario; dónde menos alarga uno nuevo o uno que se reintenta (`lugarMasBarato`, `lugarParaReintentar`) | `encomiendas/local/planificar.ts` |
| "Dejar como pendiente" y pedidos tardíos sin rehacer la ruta (`dejarParaMasTarde`, `sumarALaRuta`) · «Ahora»: una parada cercana pasa a ser la próxima, sin pedir trazado (`hacerAhora`, spec 023) | `encomiendas/local/sumar-a-ruta.ts` |
| Paradas cercanas (spec 023): las pendientes a ≤ 300 m de la activa, sin las 2 que siguen, hasta 3, y las de fuera de la ruta con punto (`paradasCercanas`, puro); la píldora «N cerca» a la izquierda de «Centrar» y su lista compacta (`ParadasCercanas`, en `ControlesMapa`); abierta, se marcan en el mapa (`PuntoMapa.resaltada`, pastilla invertida; la de afuera con «+») y tocar una lleva el mapa a ella (`useVistaCercanas`, `RutaMapa.enfoque`) | `(conductor)/…/_hooks/paradas-cercanas.ts` · `_hooks/use-vista-cercanas.ts` · `_componentes/paradas-cercanas.tsx` · `_componentes/controles-mapa.tsx` · `_mapa/capa-paradas.ts` |
| Modo prueba: nada a la base ni por WhatsApp; al salir se borra lo de la prueba (`enModoPrueba`, `entrarAlModoPrueba`, `salirDelModoPrueba`, `useModoPrueba`; `localStorage` `ares-modo-prueba`) | `encomiendas/local/modo-prueba.ts` |
| GPS simulado del modo prueba: parte en la central y avanza solo por el tramo de la línea del día hasta la parada activa (en línea recta si no hay tramo; Google Maps no se simula), a ×1, ×5, ×10 o ×20 —sobre ×5 lee cuatro veces por segundo y no pasa por el filtro de velocidad imposible— (`fuenteUbicacion`, `useSimularRecorrido`, `puntoEnCamino`; `localStorage` `ares-gps-simulado`) | `encomiendas/local/gps-simulado.ts` |
| La ruta en curso se reordena con las respuestas | `encomiendas/local/replanificar.ts` |
| `Coordenada`, `PuntoLngLat`, `Trazado`, `distanciaMetros`, `CENTRO_ARICA`, `RECUADRO_ARICA` | `geo/coordenada.ts` |
| Contrato teléfono ↔ `/api/whatsapp/*` | `encomiendas/contrato-whatsapp.ts` |
| Stores y su forma (`FilaDe`) | `encomiendas/local/idb.ts` |
| Operaciones del teléfono: lecturas, pedidos, ruta, terreno, aviso y disponibilidad, cola; migración v2 → v3 | `encomiendas/local/almacen/` (barril `index.ts`) |
| Esquema Postgres para supabase-js | `src/types/db.ts` (`Database`) |
| Cifras del panel a partir de pagos congelados | `encomiendas/pago.ts` |
| Indicadores del período y comparación con el anterior: `calcularIndicadores`, `periodoAnterior` (spec 006) | `encomiendas/indicadores.ts`, `(app)/encomiendas/_componentes/indicadores.tsx` |
| APK con respaldo web: `esApp`, `alBotonAtras`, `llamar`, `pantallaEncendida` (sin registro de llamadas desde el 2026-11-06; el escáner de Google, `escanearCodigo`, salió el 2026-12-02) | `nativo/entorno.ts`, `nativo/telefono.ts` |
| La burbuja sobre Google Maps (spec 020): `VistaBurbuja`, `permisoBurbuja`, `mostrarBurbuja`, `terminarBurbuja`, `burbujaEnAres`, `alTocarBurbuja`, `navegarA` | `nativo/burbuja.ts` |
| ⚠ guardados en el pedido (spec 022): `ubicarConDuda`, `elegirLugar` (sin consultar a nadie), `marcarRevisado`, `fijarProblemasDeRuta` · la dirección en duda entra con su primera opción: `lugarProvisorio` · la de la etiqueta (oferta, no ⚠; spec 049): `usarDireccionDeEtiqueta` (con la zona del día, `elegirConLaRuta`), `mantenerDireccionDeGuia`, `_componentes/otra-direccion-etiqueta.tsx`, y en el escáner en vivo `_hooks/use-oferta-etiqueta.ts` (un toque a la vez) · los del armado: `problemasDelArmado` · aviso dos paradas antes: `avisoAdelante` · bultos sueltos: `bultosIncompletos` | `encomiendas/local/almacen/problemas.ts` · `encomiendas/problemas.ts` · `local/direccion-etiqueta.ts` · `generar-ruta/confirmar.ts` · `(conductor)/…/_hooks/aviso-adelante.ts` · `_componentes/problemas-pedido.tsx` |
| Paso del día y cabecera de la hoja (spec 027): `pasoDelDia`, `cargaTerminada` · cargar el auto: `useCargaAuto` (`FaltaEscanear`, «Salir a repartir» → `marcarInicioReparto`) · «Resolver los ⚠» de a uno: `useResolverProblemas` · ⚠ deducidos del pedido: `problemasDelPedido` | `(conductor)/…/encomiendas/_hooks/paso-del-dia.ts`, `use-carga-auto.ts`, `use-resolver-problemas.ts` · `_componentes/cabecera-hoja.tsx` · `encomiendas/problemas.ts` |
| Botones de la parada en un solo lugar, para la tarjeta y la burbuja (en la parada: «Pedido entregado» · llamar · «No se entrega», 2026-11-06): `BotonParada`, `IdBoton`, `botonesDeParada`, `estadoDeParada`, `atenderBoton` · la vista y cuándo navegar: `vistaDeBurbuja`, `aDondeNavegar`, las 3 pendientes que siguen (`siguientesParadas`, spec 046) · en curso, permiso del día y toques (`llamar:<id>`, `escanear:<id>` de «Siguientes paradas»): `useBurbuja` | `(conductor)/…/encomiendas/_hooks/botones-parada.ts`, `vista-burbuja.ts`, `use-burbuja.ts` |
| La parada con la dirección arriba, el nombre, la foto del paquete y las fichas de la OF y del pago (spec 046): la dirección en corto para la burbuja (`direccionCorta`: calle y número, nunca se corta el número), la ficha del pago (`pagoDelPedido`: cobro, pagado o sin leer, nunca «pagado» sin leer), la miniatura de la foto para la burbuja (`hacerMiniatura`, se olvida con el día) y las fichas de la pestaña | `lib/encomiendas/direccion-corta.ts`, `(conductor)/…/_hooks/por-pagar.ts`, `lib/encomiendas/local/miniatura-foto.ts`, `(conductor)/…/_componentes/fichas-parada.tsx` |
| Aviso de APK vieja: «Hay una actualización disponible» si la instalada es más vieja que `APK_VERSION_MINIMA`; la ✕ lo esconde hasta volver a abrir la app (`mostrarAvisoApk`, sessionStorage; spec 033) | `nativo/version.ts`, `_hooks/use-avisos-del-dia.ts` |
| OF y referencia del paquete: `formatoOf`, `ofValida` (solo dígitos, sin regla de largo ni ceros a la izquierda), `textoReferencia` · el buscador del día por OF o dirección: `buscarPedidos`, `esBusquedaDeOf` (`encomiendas/buscar-pedidos.ts`), `agregarPedidoDeDireccion` y `sumarALaRuta(fecha, soloIds)` (`local/sumar-a-ruta.ts`), `BuscarPedido`/`CampoBuscar`, `useSugerencias` (`components/direccion/use-sugerencias.ts`), `NuevoDesde` (`_hooks/use-pedido-form.ts`; el paquete en la mano entra Sin ubicar si no hay lugar: `esPaqueteEnMano`, `avisoSinUbicar` en `_hooks/paquete-en-mano.ts`) · listas `TIPOS_PAQUETE`, `TAMANOS_PAQUETE`, `COLORES_PAQUETE` | `encomiendas/paquete.ts`, `encomiendas/catalogos.ts` |
| Paquete y foto en el teléfono: `guardarPaquete`, `ofRepetida`, `guardarFoto`, `purgarFotosCerradas` | `encomiendas/local/almacen/paquete.ts` |
| Carga del día (spec 005): leer la guía, la etiqueta y su código de barras (puros) | `encomiendas/lectura/{guia,etiqueta,codigo-barras}.ts` |
| Pedidos desde la guía y escaneo → "PARADA n de N": `crearDesdeGuia`, `aplicarLecturaEtiqueta`, `sinEtiquetaEscaneada`; dirección de la etiqueta: `cambiarDireccion` (`pedidos.ts`) · bultos (spec 027): `LecturaParaAplicar.escaneo` (la OF escrita suma uno con el primer número libre; la misma etiqueta no) y `reemplazaBulto` (la etiqueta de esa caja trae su número), `ResultadoEscaneo.bultoAMano` | `encomiendas/local/almacen/carga.ts` |
| Lectura de una foto. Etiqueta: solo en el teléfono, dos lecturas de ML Kit (2400 y 1600 px) que se juntan (`leerFotoEtiqueta`, `leerFotoEtiquetaDoble`, `textoDeFoto` → `leerEtiqueta` → `combinarLecturas`; spec 021). El lector: `etiqueta/` (`index`, `formatos` = el diccionario, `normalizar`, `zonas`, `campos`, `combinar`, `anonimizar` para «Copiar anonimizado» de Diagnóstico). Guía: la IA (`leerFotosGuia` → `/api/lectura`, Claude `server-only`) con el texto de control (Cloud Vision por `/api/texto` o ML Kit) | `encomiendas/lectura/{esquemas,contrato,servidor,vision}.ts`, `encomiendas/lectura/etiqueta/`, `encomiendas/local/lectura-cliente.ts`, `(conductor)/conductor/diagnostico/_componentes/probar-etiqueta.tsx`, `src/app/api/lectura/route.ts`, `src/app/api/texto/route.ts` |
| Escáner en vivo al cargar el auto (spec 028): la cámara debajo de la WebView y un evento por cuadro (códigos + renglones con caja), los cuadros de una etiqueta juntados en votos (`sumarCuadro`, `resultadoVotos`, `datosFirmes`; firme con ≥ 2 iguales, nombres parecidos juntos), la pantalla, el estado (solo lo firme al pedido, en pausa lo que hay que decidir) y los sonidos «Marimba» | `android/…/EscanerVivoPlugin.java`, `lib/nativo/escaner-vivo.ts`, `encomiendas/lectura/etiqueta/votos.ts`, `lectura/etiqueta/sesion-viva.ts` (qué hacer con cada cuadro: caja nueva por OF y bulto, confirmada con su código igual en 2 cuadros o 3 si se parece a otro, o en uno con su OF impresa al lado (`VistosCodigos`, `codigoParecido`), salida, giro del texto, foto de esta etiqueta), `lectura/etiqueta/de-cerca.ts` (de cerca: `anclaDeLaEtiqueta`, `traeSuOf`, el veto del remitente `telefonosDelRemitente`/`sinTelefonosVetados` → `Votos.vetados`), `lectura/etiqueta/claves-mal-leidas.ts` (`conClaveBienEscrita`: «JESTINATARIO:» → «DESTINATARIO:», «SULTO:» → «BULTO:», «REMIT.» → «REMITENTE:», antes de `leerEtiqueta`), `(conductor)/…/_hooks/use-escaner-vivo.ts` + `use-camara-viva.ts` (prender y apagar) + `use-oferta-etiqueta.ts` (la otra dirección) + `guardar-etiqueta-viva.ts` (guardar; `pedirFotoAlAbrir`: la foto del paquete apenas la caja es del día; `EtiquetaParaPedido`: lo leído de una OF fuera del día para el pedido nuevo) + `use-correcciones-vivo.ts` (✎ y «−1 bulto») + `enfoque-vivo.ts` (`enfocarSiFalta` → `enfocarEscanerVivo`, APK 1.19.0), `_componentes/escaner-vivo.tsx` (+ `panel-vivo.tsx`: lo de abajo de la cámara, C2–C4, C10, C11; `datos-etiqueta.tsx`), `lib/comun/sonidos-escaner.ts` (sobre `lib/comun/marimba.ts`), Diagnóstico → `probar-escaner-vivo.tsx` |
| Escanear la nómina de reparto con la cámara en vivo («Cargar la guía» → «Nóminas físicas»; specs 029, 034 y 036): el lector de la nómina (OF + dirección por encargo, sin leer el nombre; la columna BULTOS, `bultosDeRenglon`, y el TOTAL BULTOS del pie, `totalDeBultos`), el de la lista de la app de Starken en el teléfono (`bloquesListaFlete`, spec 045: OF de 9 dígitos, la dirección que termina en «ARICA»; ni el nombre ni el número del conductor), los cuadros juntados en votos (`sumarCuadroAlBarrido`: las dos formas de juntar los renglones; la OF dígito por dígito, un dígito con poca confianza de ML Kit no vota), lo decidido (`resultadoNomina`, con lo de cada encargo guardado por la identidad de sus lecturas, `decidirGuardado`; se decide una sola forma, `elegirVotosDelBarrido`), lo que falta confirmar que vence (`VENCE_MS` con el reloj del barrido, `VotosNomina.reloj` y `VotosOf.visto`), los bultos de las leídas contra el total (`ResultadoNomina.bultos`, `total`), los recuadros por encargo y las flechas a lo que falta que dibuja Android (`hojaDelBarrido`, `flechasDelCuadro`, huecos con `VotosNomina.vecinos`, fantasmas con `sinFantasmas`), las reglas que Diagnóstico compara (`ReglaFirme`, `compararReglas`) y las líneas `porConfirmar` y `bultos` de `LineaGuia` | `encomiendas/lectura/{nomina,lista-flete,barrido-nomina,tipos-nomina,bloques-nomina,cajas-nomina,votos-barrido,rumbo-nomina,reglas-nomina,ajustes-barrido,barrido-a-guia}.ts`, `(conductor)/…/_hooks/{use-barrido-nomina,barrido-en-vivo,use-barrido-de-guia,use-zona-libre}.ts`, `_componentes/camara-barrido.tsx` (+ `cargar-guia.tsx`, `visor-guia.tsx`, `lineas-guia.tsx`), `android/…/LectorCuadros.java` (la lectura de cada cuadro, uno o dos a la vez), `MarcasEscaner.java` (recuadros y flechas) y `EscanerVivoPlugin.java` (`marcar({ cajas, zona, flechas })` → `pantalla`, `iniciar({ captura: false, codigos: false, enVuelo })`), Diagnóstico → `probar-barrido-nomina.tsx` |
| Cierre del día: no entregados, resumen y borrado (poda `dias` a 60, `borrarSueltos` para fotos y propuestas sin día, spec 033 G5); cierre de sesión | `encomiendas/local/almacen/borrado.ts` (`STORES_DEL_DIA` en `idb.ts`) |
| Cambiar el estado de una parada cerrada (spec 033, G5): `cambiarResultado` (quita el evento de la cola o encola su borrado `{id, borrar: true}` + el evento nuevo), `sePuedeCambiar` (< 11,5 h y con `Pedido.eventoResultado`); el envío borra por id (`borrarCorregidos`) y aparta lo que pasó el plazo; Pendiente vuelve a la ruta con `volverALaRuta` | `almacen/correccion.ts`, `enviar.ts`, `sumar-a-ruta.ts`, `_componentes/ruta-del-dia.tsx` |
| Cerrar sesión (spec 033): primero la sesión (`cerrarSesion`, sin redirigir), después el borrado (`salirYBorrar`); borrado a medias → marca y `/login` lo termina (`terminarBorradoPendiente`) · la confirmación compartida (`useCerrarSesion`, `ConfirmarSalida`, `BotonCerrarSesion`, `BotonReintentar`) | `auth/acciones.ts`, `encomiendas/local/salida.ts`, `(conductor)/cerrar-sesion.tsx`, `app/login/borrado-pendiente.tsx` |
| Errores de Supabase Auth en español: login, contraseña nueva, «¿Olvidaste tu contraseña?» (respuesta neutra) y enlace sin señal (`tipoErrorAuth`, `mensajeLogin`, `mensajeClave`, `mensajeOlvido`, `esSinSenal`; spec 033) · cliente de flujo implícito para el correo de recuperación (`createClientRecuperarClave`) | `auth/errores.ts`, `supabase/client.ts`, `app/login/login-form.tsx`, `app/set-password/page.tsx` |
| Menú → «Tus días»: «Quedó sin cerrar» solo con datos en el teléfono, «N sin enviar» por fecha (`lineaDelDia`, `sinEnviarPorFecha`, `fechasConDatos`; spec 033) | `encomiendas/local/dias-del-menu.ts`, `encomiendas/local/almacen/lecturas.ts` |
| Plugins nativos (Java): `Telefono`; `Burbuja` con su servicio, su vista, el aviso de llegada (ubicación pasiva, ≤ 50 m) y abrir Google Maps (spec 020) | `android/app/src/main/java/cl/dashund/ares/`: `TelefonoPlugin.java`, `BurbujaPlugin.java`, `BurbujaServicio.java`, `BurbujaVista.java` (con `BurbujaPiezas.java`, `BurbujaPaquete.java` y `BurbujaSiguientes.java`, spec 046), `BurbujaLlegada.java`, `BurbujaAviso.java`, `GoogleMaps.java`, `TrasLlamar.java` (con la llamada en curso, vuelve adelante ARES o Google Maps); `WebViewAres.java` (con la burbuja en curso, la página no se congela atrás) |
| Sesión y puertas (`exigirPanel`, `exigirConductor`); rol y destino por rol (`leerRol`, `inicioSegunRol`); ficha por usuario | `auth/sesion.ts`, `auth/roles.ts`, `auth/conductor-de-usuario.ts` |
| Días "YYYY-MM-DD" en hora de Chile (`hoyChile`, `sumarDias`, `esFecha`), `MESES`; periodo del panel y su cookie | `comun/fechas.ts`, `comun/periodo.ts` (+ `periodo-servidor.ts`) |
| Orden de paradas (exacto hasta 14 puntos; si no, construcción + mejora + sacudidas; la propuesta busca a fondo —hasta 300 sacudidas seguidas sin mejora— con la pantalla `BuscandoRuta` encima, y reusa el orden de un grupo repetido entre estrategias) · bultos fuera antes, ≤ 1 % de km (`adelantarBultos`, spec 024) · con horarios (`optimizarConHorarios`, por partes en `optimizarSinCongelar`) | `rutas/orden-paradas/` (`descarga.ts`, `con-horarios.ts`, `sin-congelar.ts`) |
| Matriz de calles por bloques, en memoria, con OpenRouteService: metros y segundos (`matrizCalles`, `planificarConsultas`) · por qué falló la última consulta y cuántas van hoy (`ultimaFallaOrs`, `consultasOrsDeHoy`, spec 024) | `geo/matriz.ts`, `geo/ors/cliente.ts` |
| El costo del orden en plata: km a $130 y hora a $6.000 (`matrizDeCosto`, `pesosDeManejar`, spec 024) · avisos de la propuesta (`avisoSinTrazado`, `avisoDeHorario`) · cambiar la propuesta (`elegirAlternativa`, `quitarParada`, `devolverParada`, `retrazar`) | `encomiendas/local/generar-ruta/`: `pesos.ts`, `avisos.ts`, `cambiar-propuesta.ts` |
| Corregir con IA los sin ubicar y los ⚠ de lugar, en lote (specs 018, 040 y 049): el lote y su validación (`Lote`, `loteValido`), una llamada con Claude (`pasoLoteIA`, `resultadosDe`, `server-only`), el teléfono arma el lote y hace las dos rondas (`entradasDelLote`, `armarLote`, `corregirEnLote`, `interpretar`); los del día, a confirmar por el conductor (`corregirDirecciones`, `zonaDelDia`, `esSegura` —la calle entera, sin el número, nunca es segura—, `aplicarCorreccion`) | `geo/direccion-ia/{contrato,servidor,cliente}.ts`, `src/app/api/direccion-ia/route.ts`, `encomiendas/local/corregir-direcciones.ts` |
| Diseño del conductor (spec 050): la hoja de dos alturas y la alta solo con una vista encima (`alturasHoja`, `nivelesDe`, `nivelAlSoltar`, `nivelAlTocar`; `BottomSheet`), la ventana como hoja alta (`VentanaHoja`), el número de parada (`NumParada`), las fichas sólidas (`FICHA_SOLIDA*`, `FICHA_CONTORNO`), superficies (`HOJA_CABECERA`, `TARJETA`, `LISTA`, `FILA`, `FILA_DESTACADA`…) y botones (`BOTON_OK`, `BOTON_PELIGRO`, `BOTON_MARCA`, `CHICO`, `PILDORA`) · Cargar guía resuelve los lugares en duda: `lugarPorResolver`, `vuelveAListo` (abre en «Listo», `useCargarLineas({ reanudar })`) · leer las fotos con avance y corte (`leerFotosGuia({ senal, alAvanzar })`, `AvanceLectura`, `LecturaCancelada`, `useLeerFotos`) · «En vivo» de «Ubicando» (`ubicarCarga({ alDireccion })`, `AvisoDireccion`, `contarDirecciones`, `UbicandoGuia`) · revisar las líneas (`revisar-lineas.ts`: `lineaPorConfirmar`, «OF dudosa», «Destino incompleto», `LineaGuia.sinNumeroVisto`) · la grilla de fotos (`GrillaFotos`) · la «C» sin ruta (`puntoDePlusCodeEn`) · la parada: `CabeceraParada`, `FotoYFichas`, `CarruselParada` (`useParadaEnCurso` → `grupo`, `enFoco`, `verPedido`), `useNivelHoja` · el formulario del pedido: `usePedidoForm`, `FilaCampo`/`FilaAbre`/`SeccionForm`, `SelectorCobro`, `DireccionInput sinCaja` · el cierre (D1–D4): `CabeceraCierre`, `CierreDia`, `tiempoEnRuta`/`horaCorta` (`_hooks/tiempo-en-ruta.ts`), `ListaNoEntregados cabecera`, `Plegable titulo/icono`, `formatDiaEscrito`, `useResumenAyer` (hoy primero) · la nómina: `vistasDeNomina`, `VentanaHoja completa` · Optimizar ruta (O1–O7): el punto de partida en su tarjeta (`GenerarRutaLocal entre`), `CifrasRuta`/`BotonInvertir`/`textoInvertida`, `AlternativasRuta`, `CabeceraPropuesta titulo/subtitulo/accion`, `BotonCentrar` sobre la propuesta recogida (`RutaMapa reencuadre` → `useEncuadrePropuesta`, con el relleno del mapa en cero), las fichas suaves (`FICHA_MARCA|OK|AVISO|GRIS`) · la hoja abierta rellena lo que queda bajo el borde (`ocultoBajoElBorde`) · robustez (01-12): `claveEtiqueta`, `ofEscritaVigente`, `textoDeOtraCaja`, `sinLoDudoso`, `pasoDelCuadro(…, yaLeidas)` (con `cuadro.textoDe`), `textoDeLaEtiqueta`/`codigosConCaja` (`etiqueta/posicion.ts`), `digitosLeidos` (`etiqueta/campos.ts`), `etiquetaDeFoto` (`nativo/telefono.ts`), `CuadroVivo.cajasCodigos`/`giroTexto` (`sesion-viva.ts`), `EstadoVivo`/`EnCurso`/`anotarHueco` (`_hooks/estado-escaner-vivo.ts`), `useReubicarAlVolver`/`marcarPreguntados` (`_hooks/use-reubicar-al-volver.ts`), `ubicarCarga({ soloSiSigue })`, `leerPedido` (exportado por `almacen`), `avisoLejana` (`generar-ruta/lejanas.ts`), `cierreDelDia(pedidos, fuera)`, `NuevoDesde.vez` · animaciones: `--animate-sube-hoja|entra-parada|cascada|llena`, `--ease-llegada` (`globals.css`), `CASCADA`/`retrasoCascada` (`_componentes/movimiento.ts`), `useCuenta`/`cuentaEn` (`_hooks/use-cuenta.ts`) | `(conductor)/…/_hooks/alturas-hoja.ts`, `_componentes/{hoja,ventana-hoja,num-parada,fichas,superficies,botones,fin-guia,pegar-guia,alternativas-ruta,cifras-ruta,vista-previa-ruta}.ts(x)`, `_mapa/use-encuadre-propuesta.ts`, `encomiendas/problemas.ts`, `_componentes/ventanas-pantalla.tsx` |
| «Cargar la guía» en tres pasos (dueño, 2026-11-13): pasos arriba, fotos «Como el papel» (recuadro sin cámara en vivo: abre la del sistema), revisar «Primero los ⚠» con el teléfono de la línea (`LineaGuia.telefono`, en memoria; `conTelefonos`, `lineasParaCrear`) y los bultos leídos en la nómina (`LineaGuia.bultos` → `LineaParaCrear.bultos` → `Pedido.bultos`, spec 036; el aviso de `armarGuia` compara el total con su suma) y el resumen con cifras, IA (de a una, con teléfono: `PropuestaCorreccion.telefono`, `aplicarCorreccion(p, editada, telefono)`, `fijarTelefono`) y «No ubicados» | `(conductor)/…/_componentes/{cargar-guia,pasos-guia,visor-guia,revision-guia,lineas-guia,campo-telefono,fin-guia,pie-guia,confirmar-correcciones}.tsx`, `encomiendas/lectura/telefono-linea.ts`, `local/corregir-direcciones.ts`, `almacen/pedidos.ts` |
| «Crear N pedidos» desde la guía (spec 033): crear, ubicar de a uno con corte y parada sin señal (`ubicarCarga`, `sinRespuesta` de `ubicarDireccion`), IA solo con lo de esa carga (`cargarLineasGuia`, `ResumenCarga`), «Deshacer esta carga» (`deshacerCarga`, solo lo no tocado) | `encomiendas/local/{ubicar-carga,cargar-lineas}.ts`, `almacen/carga.ts` (`fecha-del-dia.ts` quedó sin uso: el dueño revirtió lo de medianoche, G5) |
| Ruta y carga sin trabas (spec 033, G2): «Cancelar» la búsqueda (`calcularRutaLocal(…, senal)`, `optimizarSinCongelar(…, senal)`: AbortError entre pasos, mismo resultado sin cancelar; `BuscandoRuta` con segundos), segundo toque en el mismo lugar (`useSegundoToque`: ✕ de la propuesta, «Salir igual»), la lista de la propuesta a pantalla completa (`ListaPropuesta`, fila → `enfocarPunto`), «−1 bulto» (`quitarBulto`, `sePuedeQuitarBulto`; `ResultadoEscaneo.bultoSumado`/`bultosAntes`, solo en memoria), «Quitar» la foto (`guardarDescripcionPaquete`) | `generar-ruta/index.ts`, `orden-paradas/sin-congelar.ts`, `almacen/{ruta,carga,paquete}.ts`, `_hooks/use-segundo-toque.ts`, `_componentes/{lista-propuesta,buscando-ruta}.tsx` |
| Cierre de una parada (dueño, 2026-12-02): el sello (✓ · ↻ · ✕) y su sonido (`celebrarCierre`, `alCelebrar`), el salto del resumen y el narrador («{dirección} para {nombre}», `fraseNarrador`, `narrar`; voz y encendido en Accesibilidad) | `_hooks/celebrar.ts`, `_hooks/frase-narrador.ts`, `_hooks/use-parada-en-curso.ts` (`alCerrar`), `_componentes/{sello-resultado,carril-superior,accesibilidad}.tsx`, `lib/comun/{marimba,sonidos-parada}.ts`, `lib/nativo/narrador.ts`, `android/…/NarradorPlugin.java` |
| Recorrer y cerrar (spec 033, G3): la parada recién cambiada ignora toques 600 ms (`toqueValido`, `useGuardaToque`) y el «Deshacer» junta las cerradas en la ventana (`PorDeshacer.eventos`); cambios de orden que se deshacen solo en el teléfono (`Reorden`, `volverAlOrden`, `useReordenar`: «Dejar como pendiente», «Ahora», «Pidió otra hora» con `pedirOtraHora`/`anotarHorario`, dirección a > 150 m con `reubicarPorPunto`) y el trazado en segundo plano (`retrazarRuta`, el de `sumarALaRuta`: `rutaPorCalles`, red propia y ORS de respaldo); paquetes en el mismo punto (`paradasJuntas`, fases `juntas` y `horas`, `ExtraBotones`); escáner desde la parada (`PaqueteEsperado`, `textoOtraParada`); POR PAGAR por revisar (`porPagarPorRevisar`; desde el 2026-12-02 ya no se cuenta en el cierre) y la sección «Paquete» del formulario (`usePaqueteForm`, `DatosPedido` con `porPagar`/`montoPorPagar`/`bultos`, campos que el pedido ya tenía); `ordenarRuta` reabre una ruta cerrada si entra un pendiente | `local/reubicar.ts`, `almacen/{ruta,pedidos,disponibilidad}.ts`, `_hooks/{use-parada-en-curso,use-reordenar,use-guarda-toque,guarda-toque,misma-direccion,otra-parada,por-pagar}.ts`, `_componentes/{seccion-paquete,aviso-otra-parada,cabecera-cierre}.tsx` |
| Trazado en el teléfono: pegar al camino, rumbo, metros restantes · OpenRouteService (spec 019; antes Mapbox): la línea del día y sus tramos por parada (`obtenerRutaCalles` → `RutaCalles.tramos`, `TramoDeRuta`); dar la vuelta solo en calles anchas (`vuelta.ts`: tipo de ORS 1 carretera y 2 principal), y en la ruta del día, donde se devolvía en un pasaje o residencial, ese pedazo se vuelve a pedir de frente; antes de armar la ruta, una parada pegada a una troncal que no es su calle se corre a la calle local (`acceso.ts` con las calles de las teselas de OpenFreeMap, `teselas.ts`; spec 019, antes Tilequery de Mapbox; `corregirAccesos`) · hacia la parada activa (spec 020; reemplaza la navegación tramo a tramo): `haciaParada` da metros, segundos, punto pegado, lo que falta y rumbo por el tramo de la línea del día (`tramoHacia`), o en línea recta fuera de él; desde la 047, fuera de él se traza de nuevo desde el auto (`hayQueRetrazar` decide, `trazarDesdeElAuto` traza por la red propia con el rumbo del auto y llega en el sentido de la línea del día); terreno 2026-11-29: el rumbo de la flecha y el mapa es el del auto ajustado a la calle (`rumboParaMostrar`, `rumboAdelante` 10 m), el desvío también se nota por el rumbo (`rumboEnMovimiento`) y la salida de cada parada se traza desde el auto si el tramo sale al revés (`anotarRumboDeManejo`, `saleAlReves`, `Ubicacion.rumboManejo`) | `geo/trazado.ts` · `geo/hacia-parada.ts` · `geo/desvio.ts` · `geo/rumbo-del-auto.ts` · `geo/red/desde-el-auto.ts` · `geo/ors/` · `geo/acceso.ts` · `geo/teselas.ts` |
| Mapa sin conexión (spec 047): `cargarRecurso` atiende `ares-mapa://` con Cache Storage `ares-mapa-v1`; `descargarMapa` / `descargarSiHaceFalta` bajan la caja fija de Arica (`teselasDeArica`, `letrasYIconos`); sin estilo, fondo liso (`crearMapa`) | `geo/mapa-guardado/` · `_mapa/crear-mapa.ts` |
| Ubicar una dirección (`ubicarDireccion`): limpiar la consulta, `coincidenciaCalle` (tipeo acotado), catálogo de calles de Arica (`callesParecidas`); «X con Y» en la esquina (`dosCallesDe`, `esquinasDe`; spec 049); los errores de lectura de la cámara (`corregirLectura`, y con el catálogo `corregirConCatalogo`; spec 044); Google da el número de casa y OSM las calles y los lugares (spec 019); sugerencias al escribir (`sugerirDirecciones`: Plus Code y Google) | `geo/geocoding/`: `ubicar.ts`, `consulta.ts`, `errores-lectura.ts`, `calles.ts` + `calles-arica.ts` (generado), `esquinas.ts` + `esquinas-arica.ts` (generado), `completar-numero.ts`, `google.ts`, `nominatim.ts`, `sugerir.ts`, `codigo.ts`; `index.ts` es el barril |
| Calle repetida (spec 035): separar la referencia (`separarReferencias`, `calleYNumero`; con dos calles, `otraCalleConElNumero` y `decidirDosCalles` en `geocoding/dos-calles.ts`, spec 048: vale la que tiene el número), los lugares de un nombre repetido (`lugaresDeCalle`, `cruzaCon`, `cruceNombrado`), las poblaciones del plano municipal (`poblacionesDe`, `poblacionesEscritas`, `nombrePoblacion`), una opción por lugar (`ubicarEnLugares`) y el filtro por la zona de la ruta (`elegirConLaRuta`); el lugar elegido sin la puerta queda ⚠ solo la calle (`elegidoUnLugar`, spec 049); el aviso dos paradas antes (`lugarSupuesto`, `lib/encomiendas/problemas.ts`) | `geo/geocoding/`: `referencias.ts`, `lugares.ts` + `lugares-calles.ts` (generado), `poblaciones.ts` + `poblaciones-arica.ts` (generado del plano), `calle-repetida.ts` |

## 5. Pendiente

- `valor_pago` es `numeric`: PostgREST lo entrega como texto y `pago.ts` lo convierte.
- Guía y etiqueta escaneadas, posición en la ruta: spec 005.
