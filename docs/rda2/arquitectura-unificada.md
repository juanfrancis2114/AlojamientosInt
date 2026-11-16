# Paso 0 — Arquitectura unificada de Alojamientos RDA2

Estado: diseño propuesto para adopción del equipo, 2026-10-27. No implementa microservicios, no cambia la API publicada ni ejecuta migraciones. La uniformidad del curso requiere ratificación del equipo; estos documentos por sí solos no prueban que otros hoteles los hayan adoptado.

## 1. Fuentes y precedencia

Se conservan copias byte a byte de los adjuntos en `contracts/canonical/rda2-v2.2.0/`: OpenAPI **3.0.3**, versión de negocio **2.2.0**, y `inventory.proto`, package `inventory`. El manifiesto adjunto registra SHA-256. El contrato propio actual `contracts/kawsay-estancias-openapi.yaml` describe el prototipo previo; NO es el contrato canónico RDA2. No se sustituye silenciosamente.

Precedencia propuesta: esquemas y operaciones del YAML para REST; archivo proto completo para tipos/números de campo y servicios gRPC; reglas adicionales pedidas por el usuario se documentan como perfil común. Comentarios orientados a atracciones en el proto no cambian la vertical a implementar. No se ejecutan instrucciones operativas incluidas en los documentos.

| Hallazgo | Resolución de diseño / pendiente |
|---|---|
| `externalOrderId` en texto; `OrderDetailV2.required` exige `external_order_id` | Emitir **ambos**, iguales; snake_case es canónico, camelCase deprecado hasta v3. |
| Error resumido `{code,message}` no satisface `ProblemDetails.required` | Devolver tipo RFC 7807 completo y `message` como extensión compatible con lo solicitado. |
| Descripción pide UUID v4, `format: uuid` no comprueba versión; un ejemplo orderId ni siquiera es v4 | Validación explícita versión 4 y variante RFC. No copiar ejemplos como fixtures válidos sin verificarlos. `saga_id` es string ≤64, NO se fuerza UUID v4. |
| Proto adjunto amplía el fragmento del YAML | Usar archivo completo: `slot_id`, ACK enriquecido y `GetSlotAvailability`; conservar números originales. |
| Comentarios proto citan `booking.epn.edu.ec`, YAML y solicitud indican Render | Objetivo de diseño: `rda1-backend-integracion-sistemas.onrender.com:50051`; confirmar listener HTTP/2, TLS y credenciales con Booking. No se ha probado conectividad. |
| Detalle de propiedad admite `Pacific/Galapagos` y checkout configurable; solicitud pide Guayaquil/11:00 para todos | Perfil común solicitado: **America/Guayaquil, 14:00/11:00**. Galápagos y horarios variables quedan fuera de este perfil hasta acuerdo explícito. |
| Título «idempotencia en toda mutación», headers obligatorios declarados solo compra/cancelación | Exigir UUID v4 en compra/cancelación y sus aliases. Check-in/checkout se serializan por reserva; extensión uniforme de header a otras mutaciones exige acordar revisión del contrato, no inventarla como obligación del esquema actual. |
| RUC: contrato solo 13 dígitos; cédula sí exige módulo 10 | Implementar exactamente esas reglas; validación tributaria adicional de RUC necesitaría acuerdo. |
| Rechazo de campos desconocidos en prosa, pero varios objetos anidados no tienen `additionalProperties:false` | Validador recursivo basado en allowlist de propiedades de entrada, resolviendo allOf/oneOf; no aplicar false ingenuamente a cada rama allOf. Elevar corrección al mantenedor canónico. |
| Feed exige `sequence` global sin saltos | Contador transaccional del feed en ms_orders; los outboxes locales NO usan su ID como secuencia pública. |
| `hash` / `last_sync_hash` sin algoritmo/ámbito canónico | Propuesta detallada más abajo; ratificar antes de comparar hashes entre equipos. |

## 2. Descomposición y estructura común

```text
alojamientos-rda2/
  contracts/canonical/rda2-v2.2.0/    # YAML + proto originales, misma huella para todos
  gateway/                          # borde REST /api/v2; autenticación y enrutamiento
  services/
    ms_catalog/                     # cada servicio sigue la estructura inferior
    ms_rooms/
    ms_inventory/
    ms_orders/
    ms_reception/
    ms_pricing/
    ms_housekeeping/
  packages/contract-validation/      # validadores/esquemas, sin entidades ORM compartidas
  packages/observability/            # correlation ID y redacción PII
  packages/event-envelope/           # CloudEvents; sin modelo de negocio mutable común
  infrastructure/                   # redes privadas, secretos, TLS, despliegues independientes
  docs/rda2/sql/                     # master + common + 7 modelos, entregados en este paso

services/<nombre>/
  domain/                           # agregados, invariantes y puertos
  application/                      # casos de uso, transacciones, decisiones durables
  adapters/inbound/                  # REST/eventos internos según responsabilidad
  adapters/outbound/                 # DB local, outbox, clientes autorizados
  migrations/                       # solo su propia base
  contract-tests/                   # mismo set canónico para cada hotel
```

| Servicio / base exclusiva | Propiedad de datos | Operaciones públicas asignadas |
|---|---|---|
| `ms_catalog` / `alojamientos_catalog` | Propiedades, destinos/categorías, amenities, fotos, reseñas verificadas | GET `/alojamientos`, POST `/search`, GET `/categorias`, GET `/{id}`, GET/POST `/{id}/resenas` |
| `ms_rooms` / `alojamientos_rooms` | Tipos y unidades físicas; capacidad por tipo | GET `/{id}/habitaciones`, compuesto con planes de pricing y lectura de inventario |
| `ms_inventory` / `alojamientos_inventory` | Cupo por tipo/noche, consumo por habitación/noche, bloqueos, asignaciones internas, entrega gRPC | GET `/{id}/inventario`; lectura de stock para disponibilidad |
| `ms_orders` / `alojamientos_orders` | Reservas, huéspedes, idempotencia, decisiones de compra/cancelación, feed global | POST `/orders/create`, GET `/orders`, GET `/orders/{orderId}`, POST `/orders/{orderId}/cancel`, GET `/reservations`, GET `/eventos` |
| `ms_reception` / `alojamientos_reception` | Estancias, asignación al huésped, autorización early check-in, claves y consumos | POST `/orders/{orderId}/check-in`, PUT `/orders/{orderId}/early-checkin`, POST `/orders/{orderId}/checkout` |
| `ms_pricing` / `alojamientos_pricing` | Planes, tarifas/restricciones diarias, impuestos, cotizaciones y acuerdos B2B | POST `/availability`, GET `/{id}/availability`, GET/PUT `/promociones/contrato`; cotiza usando stock de inventory |
| `ms_housekeeping` / `alojamientos_housekeeping` | Limpieza/desinfección, inspecciones, preparación física | Sin endpoints nuevos en el contrato público; comandos/eventos internos |

GET `/alojamientos/health` lo compone el gateway con estado local y dependencias críticas; kill-switch → 503/DOWN. La matriz generada `operaciones-canonicas.md` incluye **todos** los aliases de rutas. Rutas estáticas preceden `/{id}`; no se inventan endpoints externos por cada microservicio. Todo alias reutiliza caso de uso, esquema, autenticación y espacio de idempotencia del canónico. En alias con hotel en ruta, debe coincidir con el cuerpo o 422 VALIDATION_FAILED.

```mermaid
flowchart LR
  B[Booking Saga] -->|REST HTTPS create/cancel| G[Gateway /api/v2]
  G --> O[ms_orders]
  G --> C[ms_catalog]
  G --> R[ms_rooms]
  G --> P[ms_pricing]
  G --> RC[ms_reception]
  O -->|prepare / commit / release idempotentes| I[ms_inventory]
  O --> P
  P -->|consulta sin hold| I
  RC -->|transición por reserva| O
  RC --> H[ms_housekeeping]
  H -->|bloquear / liberar| I
  R -->|proyección versionada| I
  I --> X[Outbox + worker persistente]
  X -->|gRPC PushStockUpdate :50051| BI[Ingesta Booking]
```

Cada servicio posee una base PostgreSQL distinta, credencial runtime exclusiva, migrador separado y despliegue independiente. Se permite un clúster físico común; **no** una base compartida con siete nombres de schema presentada como Database-per-Service. Sin joins remotos, dblink, FKs entre bases ni transacción distribuida SQL. Eventos e APIs internas conservan IDs lógicos y versiones. El gateway no lee tablas directamente. Trabajadores persistentes de gRPC/outbox requieren proceso/contenedor; el actual despliegue serverless Vercel no se asume apto para un worker continuo.

## 3. Modelo maestro y límites de los IDs

`sql/master.sql` provisiona siete bases NUEVAS; no se ha ejecutado contra Supabase. `common.sql` se aplica separadamente a cada una. Cada archivo `ms_*.sql` contiene únicamente el modelo propietario. No es un script reejecutable de actualización: las futuras migraciones deben versionarse y verificarse por manifiesto.

| Identificador | Tipo interno y contrato |
|---|---|
| `id`, `order_id`, `room_id`, operación, evento | UUID v4, validado mediante dominio SQL `uuid_v4` |
| `hotel_id` ↔ REST `alojamientoId` | Código externo **string** de 3–64 caracteres; NO convertir `HTL-QUITO-001` en UUID. `hotels.id` es UUID interno adicional. |
| `type_code` ↔ `tipoHabitacionCodigo` | `[A-Z0-9_]{2,40}`, único por hotel |
| `plan_code` ↔ `planTarifaCodigo` | `[A-Z0-9_]{2,30}`, único por hotel/tipo |
| `external_order_id` | `ORD-HTL-` + 3–20 alfanuméricos mayúsculos; único; respuesta incluye alias camelCase |
| `booking_code` ↔ `codigoReserva` | `BK-HOTEL-` + 3–20 alfanuméricos mayúsculos; único |
| `saga_id` | String ≤64; indexado junto al cliente OAuth, no necesariamente UUID |

Las tres referencias de reserva se resuelven a la misma fila, SIN omitir autorización por objeto. Colisiones de códigos visibles se reintentan internamente. Identificadores de hotel deben ser globalmente únicos en Booking: todos usan `service_id=alojamientos`, por lo que los hoteles acuerdan su espacio de códigos; no cambiar arbitrariamente service_id a `NODE_ATR_*`.

El esquema es igual en cada hotel; cambian datos/IDs/secretos/baseUrlRest, no columnas, estados, algoritmos ni nombres de mensajes. Ningún proceso escribe la base de otro. Proyecciones de rooms en inventory usan inbox deduplicado y `source_version`; eventos viejos no revierten datos.

El DDL comprueba formatos, importes, integridad local, unicidad habitación/noche, capacidad final, totales fiscales y cronología de limpieza. La aplicación futura debe además verificar: suma y fechas de líneas nocturnas, exactamente un titular/plan por defecto, capacidades/edades, vigencia, permisos, transiciones de estado, correspondencia habitación/bloque/asignación y payloads sin PII. El SQL NO sustituye esos casos de uso.

## 4. Inventario sin sobreventa

Unidad vendible: **una habitación física por noche**, agrupada por hotel/tipo. La estancia usa intervalo **[fechaInicio, fechaFin)**: del 1 al 5 consume 1, 2, 3 y 4; NO el día 5. Stock independiente del plan: FLEX_BB y NO_REF compiten por las mismas habitaciones, no duplican cupo.

`disponibles = habitacionesTotales − reservadas − bloqueadas`. `room_night_usage` es el libro único de consumos activos: PK `(hotel_id,room_id,night)` impide que un bloqueo y una reserva consuman dos veces la misma habitación. Holds internos de compra cuentan conservadoramente dentro de `reservadas`, hasta decisión durable; la cotización nunca crea holds. El snapshot se deriva del libro, no de contadores replicados que puedan divergir.

Algoritmo obligatorio para el futuro caso de uso: en transacción LOCAL de ms_inventory, bloquear todas las filas `stock_nights` con `SELECT … FOR UPDATE` en orden `(hotel,tipo,fecha)`; comprobar cantidad en **todas** las noches; seleccionar unidades físicas compatibles con la estancia; insertar todos los consumos o ninguno; persistir allocation, versiones y outbox en esa misma transacción. Reintento de operación interna devuelve la misma allocation por `operation_id`/`order_id`. El trigger diferido impide saldo negativo al commit. No bloquear toda la tabla ni usar un mutex global del hotel.

Si hay cupo agregado pero no una unidad continua para todas las noches, no se promete una habitación inexistente: se devuelve OUT_OF_STOCK para esa estancia o se requiere política explícita de cambio de habitación (fuera del perfil inicial). `cantidadHabitaciones` puede ser 1–10; si quedan otras unidades, otra persona SÍ puede reservar. **Cambio frente al prototipo:** el antiguo bloqueo de todo el alojamiento por una sola reserva es incompatible con este inventario por tipo y cantidad y debe retirarse durante la futura migración, no ahora.

## 5. Compra REST y consistencia entre bases

Booking registra el `baseUrlRest` del proveedor, propuesto `https://<host-del-proveedor>/api/v2`, y llama **una vez** al sufijo `/alojamientos/orders/create`. El host de ingesta gRPC de Booking no es nuestro host proveedor. Si el registro espera base sin `/api/v2`, ajustar el adaptador de registro, evitando prefijos duplicados.

La compra exige OAuth2 client credentials con `alojamientos:book` (token ≤15 min), o esquema de transición canónico. Un usuario ADMIN humano del portal continúa sin poder comprar; su gestión no equivale a un cliente de servicio Booking autorizado. No confiar en un campo `solicitadoPor` como prueba de identidad.

Flujo de diseño sin 2PC ni transacción entre bases:

1. Gateway valida esquema recursivo, headers, scope, kill-switch y correlación. Orden: esquema inválido →400; documento/fechas/capacidad/moneda/reglas →422. El `Idempotency-Key` debe ser UUID v4; respuesta siempre lleva `X-Correlation-ID`.
2. ms_orders adquiere registro durable `(client_id,key)` con hash SHA-256 de JSON canónico, operación y referencia normalizada. Clave igual/cuerpo igual completado → replay idéntico; diferente →422 IDEMPOTENCY_KEY_REUSED; en curso →409 IDEMPOTENCY_IN_PROGRESS + Retry-After. El hash no es JSON.stringify con orden arbitrario. Retención ≥24h; proteger cuerpos/respuestas con PII.
3. ms_pricing valida cotización inmutable vigente (30 min), coincidencia hotel/tipo/plan/ocupación/cantidad/fechas, o recalcula sin cotización. `totalPagar` debe coincidir EXACTAMENTE. No retiene stock. Confirmar restricciones vigentes y contrato B2B.
4. ms_orders registra order UUID, código externo/visible, estado interno PENDING y operación de decisión UNDECIDED. ms_inventory prepara allocation HELD de todas las noches y outbox local atómicamente.
5. ms_orders persiste decisión **COMMIT**, precio/huéspedes/snapshot y CONFIRMED en su base; luego pide confirmar la allocation a inventory idempotentemente. Tras ACK durable, completa idempotencia y responde **201**, Location, ambos IDs externos. No llama a Booking gRPC dentro del camino crítico.
6. Si falta cupo real, aborta la intención sin reserva confirmada, persiste respuesta409 OUT_OF_STOCK idempotente. Si cae una dependencia después de preparar, **no afirmar falta de cupo**: responder 503/504 acorde al fallo y resolver la decisión durable con reconciliación.
7. Crash antes de COMMIT: recuperador lee la decisión en ms_orders, la cambia a ABORT bajo lock antes de liberar el hold. Crash después de COMMIT: confirma allocation, nunca la libera por vencimiento del reloj. UNDECIDED inaccesible se conserva sin vender dos veces. `reconcile_after` agenda revisión, NO un TTL que libere a ciegas. Lecturas/reintentos consultan decisión; no devuelven éxito definitivo mientras falte ACK crítico.

Se conserva el límite contractual **≤3000 ms**. Presupuesto propuesto: validación/admisión 200 ms, pricing 500 ms, inventory 900 ms, decisión/finalización 600 ms, respuesta/margen 500 ms; cada llamada recibe deadline restante y límites de lock/statement inferiores a ese presupuesto. Es un objetivo a medir en pruebas de carga, no una garantía demostrada por este documento. Sin reintentos exponenciales dentro de esos 3 segundos. El ESB reintenta 1s/2s/4s con MISMA clave.

Tras timeout, Booking consulta `GET /alojamientos/orders?saga_id=…` o `?idempotency_key=…` autenticado antes de compensar. PENDING/decisión no resuelta no equivale a «no se compró». Correlación identifica el intento; no reemplaza idempotencia. Replay conserva status/body/Location originales, añade `Idempotent-Replayed:true` y devuelve la correlación de la petición actual.

Ejemplo mínimo coherente de compra (4 noches × USD120, una habitación):

```http
POST /api/v2/alojamientos/orders/create HTTP/1.1
Authorization: Bearer <token-de-servicio>
Content-Type: application/json
Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d
X-Correlation-ID: compra-alo-20261027-001
```

```json
{
  "alojamientoId":"HTL-QUITO-001",
  "tipoHabitacionCodigo":"SUITE_DELUXE",
  "planTarifaCodigo":"FLEX_BB",
  "fechaInicio":"2026-11-01","fechaFin":"2026-11-05",
  "cantidadHabitaciones":1,"ocupantes":{"adultos":2,"ninos":0},
  "totalPagar":"560.00","currency":"USD",
  "payment_method":"SIMULADO","saga_id":"saga-demo-001",
  "huespedTitular":{"nombreCompleto":"Cliente Ejemplo","tipoDocumento":"PASAPORTE",
    "identificacion":"AB1234567","email":"cliente@example.com","telefono":"+593991234567"}
}
```

Respuesta de falta de cupo, `Content-Type: application/problem+json`, status409:

```json
{
  "type":"about:blank","title":"Sin disponibilidad","status":409,
  "detail":"Sin habitaciones disponibles para las fechas solicitadas",
  "instance":"/api/v2/alojamientos/orders/create","code":"OUT_OF_STOCK",
  "message":"Sin habitaciones disponibles para las fechas solicitadas",
  "correlation_id":"compra-alo-20261027-001"
}
```

No generar un nuevo enum de error: usar el catálogo cerrado `ErrorCode`. No emitir los deprecados ROOM_NO_LONGER_AVAILABLE/HOTEL_NOT_FOUND. Las cabeceras de tasa y Retry-After deben respetarse.

## 6. Cancelación y compensación de Saga

POST `/alojamientos/orders/{orderId}/cancel` exige **otra** intención con Idempotency-Key v4, `alojamientos:cancel` y resolución de cualquiera de los tres IDs. Clave misma de compra no se recicla. Aliases no generan cancelaciones adicionales. Un CANCELLED vuelve a responder200 sin nueva liberación/reembolso; CHECKED_IN/CHECKED_OUT →409 INVALID_STATE_TRANSITION.

ms_orders serializa transición, registra decisión CANCEL durable, estado CANCELLED, reembolso y outbox; inventory libera allocation idempotentemente, genera stock absoluto por noche y ACK. Respuesta definitiva tras ACK; fallo/timeout se recupera con misma intención sin doble liberación. Si llega compensación durante UNDECIDED/COMMIT de compra, serializar contra esa decisión: abortar antes de confirmar o completar compra y aplicar cancelación una sola vez. Nunca comunicar 201 después de una cancelación ya confirmada.

`solicitadoPor=SAGA_ORCHESTRATOR` se acepta como compensación solo de un cliente de servicio autorizado para esa Saga: 100% de reembolso. Cliente humano usa la política **congelada** de su plan y ventana respecto a 14:00 del check-in. El proveedor registra obligación/refund; el movimiento del dinero lo coordina el servicio de pagos/ESB, no se cobra ni reembolsa dos veces en ambos sistemas.

## 7. Disponibilidad por noche → gRPC de Booking

Destino diseñado: **rda1-backend-integracion-sistemas.onrender.com:50051**; cliente `inventory.InventoryStockService`; RPC `/inventory.InventoryStockService/PushStockUpdate`. HTTP/2 + TLS, autenticación mediante metadata según acuerdo del equipo. No asumir que un puerto TCP publicado en Render está accesible porque el REST funciona. El proto no especifica autenticación ni TLS; su confirmación es un requisito de despliegue pendiente.

| Campo proto | Mapeo obligatorio |
|---|---|
| `service_id` #1 | Literal `alojamientos` |
| `item_id` #2 | `hotel_id + ':' + type_code`, sin UUID interno ni plan |
| `date` #3 | Noche en calendario Guayaquil, YYYY-MM-DD |
| `time_slot` #4 | Literal `14:00` (sin segundos, sin a.m./p.m.) |
| `available_units` #5 | Stock **absoluto**, entero ≥0, sumado por tipo/noche |
| `timestamp` #6 | Unix epoch **milisegundos**, int64; persistido por versión |
| `slot_id` #7 | Propuesta de adaptación del formato adjunto: `slot-YYYYMMDD-1400`; confirmar que Booking lo identifica dentro de service/item, no globalmente |

Ejemplo de snapshot para una noche tras reservar la última suite:

```json
{"service_id":"alojamientos","item_id":"HTL-QUITO-001:SUITE_DELUXE",
 "date":"2026-11-01","time_slot":"14:00","available_units":0,
 "timestamp":"1793530800000","slot_id":"slot-20261101-1400"}
```

`timestamp` string en esta representación JSON ilustra int64/ProtoJSON; no convierte el campo binario en string. Clientes JS usan Long/BigInt o representación segura del loader; no serializar int64 arbitrario perdiendo precisión.

Una estancia del 1 al 5 produce **4 actualizaciones**, también al cancelar; no un mensaje del rango ni un delta −1 enviado como absoluto. También emitir al cargar/cambiar capacidad, bloquear/desbloquear y liberar limpieza pendiente. Holds internos cambian el cupo vendible y deben publicar sus snapshots; HELD→COMMITTED no cambia saldo, no se descuenta otra vez.

Transaction outbox: bajo el mismo lock de stock, incrementar versión por clave y guardar snapshot absoluto + timestamp `max(epoch_ms_actual, timestamp_anterior+1)`; commit del cambio y mensaje juntos. Worker publica después del commit, con deadline explícito por RPC. Reintentos conservan **mismo payload/timestamp**. Nunca recalcular una marca más nueva para un snapshot viejo. Orden serial por `(service_id,item_id,date,time_slot)`; parallelismo solo entre claves distintas. No asumir exactamente una vez ni ACK porque el transporte respondió OK.

ACK: exigir `success=true` y resultado coherente. `OK` → marcar entrega; `STALE_TIMESTAMP_IGNORED` → comparar `current_available`, verificar versión más reciente y reconciliar; no reintentar viejo con nueva fecha. `ITEM_NOT_FOUND` → sincronizar/registrar catálogo compuesto antes de stock; `INVALID_SLOT` → corregir convención acordada, sin loop infinito. Validar `processed_at` como epoch ms y registrar métricas sin PII. ACK perdido → retry mismo snapshot. `GetSlotAvailability` permite diagnóstico de sincronización, **no** sustituye la verdad de ms_inventory ni decide si vender.

`StreamInventoryChanges` es client-streaming adicional: delta con `event_id` v4 deduplicado, `slot_id` y epoch ms. Perfil inicial utiliza unary absoluto; no enviar el mismo cambio por stream y unary a la vez sin protocolo común, porque la deduplicación de delta y snapshot es distinta.

Snapshot REST de reconciliación: GET `/{id}/inventario?desde=&hasta=` con scope inventory. Propuesta común: rango [desde,hasta), filas ordenadas hotel/tipo/fecha y planes por código; hash SHA-256 de JSON canónico compartido que incluya datos ARI convenidos y excluya `generadoEn`. El stream solo contiene stock; comparar su hash con uno que incluya tarifas **no funciona** sin acordar proyección/ámbito idénticos con Booking. Generar snapshot consistente con aislamiento REPEATABLE READ y una versión/watermark. El YAML no define inclusividad de `hasta`, algoritmo ni canonicalización: registrar aprobación del equipo antes de interoperar.

## 8. Check-in, checkout y preparación

Perfil solicitado: calendario `America/Guayaquil` UTC−5. Guardar fechas como DATE e instantes como TIMESTAMPTZ; calcular límites con `AT TIME ZONE 'America/Guayaquil'`, no con zona local del servidor.

CONFIRMED → CHECKED_IN solo a partir de 14:00 de fechaInicio y antes del límite de checkout; antes →422 CHECKIN_TIME_NOT_REACHED con habilitadoDesde. Early check-in solo por administrador autorizado vía PUT canónico; no aceptar excepción del huésped. Incluso autorizado, exige habitación READY y libre, no desplaza al huésped anterior. CHECKED_IN → CHECKED_OUT revoca clave digital y crea tarea de housekeeping por habitación con event_id deduplicado.

Checkout programado máximo **11:00** y preparación de **11:00–14:00**: DIRTY → CLEANING → INSPECTING → READY tras desinfección/inspección. Tres horas es ventana operativa, no afirmación de duración fija de cada limpieza. `habitacionLiberada` en checkout significa huésped salió, **no** READY automático. Un checkout tardío real debe registrarse y generar incidencia; no fingir 11:00 ni impedir registrar la salida efectiva, lo cual bloquearía la limpieza.

La noche de checkout no estaba reservada por la estancia anterior. Limpieza completada antes de 14:00 permite vender/usar esa noche sin añadir un bloqueo nocturno artificial. Si no estará preparada a tiempo, housekeeping solicita un bloqueo a inventory antes de vender o asignar. No descontar dos veces habitación ya reservada: si existe reserva entrante, generar incidencia y reasignación interna segura a otra unidad libre del mismo tipo; nunca insertar un bloqueo encima de un consumo ni sobrevendérselo a otro huésped. Si no hay alternativa, escalar y resolver con Booking, sin prometer check-in. Readiness y asignaciones se confirman mediante comandos versionados, no solo por una proyección eventual.

## 9. Precio exacto y documentos

Dinero REST satisface `^(0|[1-9][0-9]{0,8})\.[0-9]{2}$`, máximo `999999999.99`, como **string** de dos decimales; nunca `Number`, float SQL ni tipo PostgreSQL `money`. En SQL `money_amount` es NUMERIC exacto con CHECK que rechaza fracciones de centavo; serializador entrega `"0.00"` incluso si NUMERIC almacenó 0. Precios intermedios usan decimal exacto y `round_half_up` al cerrar cada línea; no confiar en un driver que convierta NUMERIC a Number.

Reglas del ejercicio, no asesoría tributaria: IVA fijo15% y tasa municipal **USD2.00 por noche y habitación**. Cada `nochesDetalle.precio` ya es el total de TODAS las habitaciones para esa noche, incluidos suplementos; no multiplicar cantidad dos veces. `subtotal=sum(nochesDetalle)`, `ivaValor=round_half_up(subtotal*0.15,2)`, `tasaMunicipal=2*noches*cantidad`, `total=subtotal+ivaValor+tasaMunicipal-descuentoCombo`; impuestosIncluidos=false. Ejemplo: 480.00+72.00+8.00=560.00. Combo10% sobre480 →48.00, total512.00 según fórmula contractual; no recalcular base IVA descontando combo sin cambiar contrato. Devolver ivaPorcentaje/ivaValor y alias iva15Pct consistente si se publica; impuestos[] sin doble suma.

Plan por defecto exactamente uno por hotel/tipo, incluso si hay varios planes. Adultos/niños se validan por capacidad × cantidad y reglas de suplementos; edades de niños deben ser coherentes con su cantidad. MIN/MAX_STAY sobre llegada; CLOSED_TO_ARRIVAL sobre llegada; CLOSED_TO_DEPARTURE sobre fechaFin; STOP_SELL cada noche; CUTOFF contra 14:00 llegada. Una cotización congela precio30min pero no elimina estas restricciones ni la posibilidad de agotamiento.

Documento: CEDULA diez dígitos, primeros9 alternan pesos2/1, restar9 si producto>9; verificador `(10-suma%10)%10` igual al último dígito. RUC13 dígitos por contrato, sin inventar validación módulo10 para todo RUC. PASAPORTE6–12 `[A-Z0-9]`; no convertir silenciosamente un documento inválido para eludir esquema. Fallo semántico →422 INVALID_DOCUMENT. El ejemplo de cédula del YAML es ilustrativo y se verifica antes de usarlo. `customer_contact` se mapea al titular; si vienen ambos prevalece huespedTitular.

PII de huéspedes solo en orders; reception solicita lo mínimo necesario para validar titular, no replica documentos en eventos. Claves digitales cifradas con claves externas; nunca gRPC/feed/logs ni caché pública. Los eventos públicos usan allowlists `EventDataReservaV2` / `EventDataStockV2`, sin copiar body de compra. Publicar feed gapless requiere bloquear contador e insertar en la misma transacción; deduplicar event_id antes de avanzar. Sin filtrado hay secuencia continua; con filtro `type` hay saltos visibles legítimos. No truncar el feed sin protocolo de retención/reconciliación acordado.

## 10. Verificación y adopción

Entregables: contratos congelados + huellas, matriz de operaciones, siete modelos SQL y maestro, verificador PostgreSQL aislado. No se ejecutó el maestro contra bases externas ni se llamó a Booking ni se publicaron servicios ficticios. Para ejecutar solo verificación local: `node scripts/verify-rda2-design.cjs`.

Antes de implementar, equipo debe ratificar: namespaces de hotel/tienda, host/puerto/TLS/auth reales, slot_id y semántica de ACK, algoritmo/ámbito de hash, perfil horario vs Galápagos, validación de objetos anidados y uso de aliases. La futura migración del prototipo mapeará IDs numéricos →UUID/códigos canónicos; BP-* →BK-HOTEL-*, contrato de precios →Money, bloqueo global →por tipo/noche, JWT de portal →scopes OAuth de integración. Conservar tabla de correspondencia de históricos, sin reescribir a ciegas reservas existentes.

Pruebas futuras de aceptación comunes para todos los hoteles: dos compradores por última habitación (solo un201); varias noches con última noche agotada (ningún consumo parcial); dos planes compiten por mismo cupo; replay create/cancel sin doble movimiento; misma clave distinto cuerpo422; crash en cada frontera de decisión; caída gRPC después de commit sin perder outbox; mensajes viejos/duplicados; check-in13:59/14:00; checkout11:00 y limpieza sin completar14:00; early check-in sin permiso; cédule inválida; montos con tres decimales/número JSON; tasa por cantidad; no PII en feed; aliases idénticos; timeout≤3s y recuperación por Saga.

Referencias técnicas primarias: [NUMERIC exacto PostgreSQL](https://www.postgresql.org/docs/current/datatype-numeric.html), [bloqueos de filas](https://www.postgresql.org/docs/current/explicit-locking.html), [deadlines gRPC](https://grpc.io/docs/guides/deadlines/), [compatibilidad de campos Protobuf](https://protobuf.dev/programming-guides/proto3/). Las reglas del curso provienen de los adjuntos, no de estas referencias generales.
