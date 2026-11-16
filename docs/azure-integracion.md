# Alojamientos v2 — Azure, REST y CloudAMQP

**Actualización:** para las siete imágenes de microservicios independientes, usar [microservices/README.md](../microservices/README.md) y compose.microservices.yml. El resto de este documento describe la alternativa de fachada dentro del backend NestJS original.

La fachada canónica se implementa en el backend NestJS actual, bajo **/api/v2/alojamientos**, conservando /api/v1 para la web. Es un nodo proveedor desplegable en una App Service; el diseño de siete microservicios de `docs/rda2` sigue siendo una propuesta de descomposición, no siete procesos desplegados. Los archivos interrumpidos de `integration/local` no son el runtime ni se empaquetan.

## Comportamiento implementado

- Contrato original v2.2.0 congelado en `contracts/canonical/rda2-v2.2.0`; esquemas AJV, Money string con decimal.js, IVA15%, tasa2USD por habitación/noche, Guayaquil, módulo10 de cédula y validación de RUC/pasaporte.
- Rutas canónicas y aliases del YAML; catálogo, búsqueda, planes, disponibilidad, cotización30min, órdenes, cancelación Saga100%, consulta por los tres identificadores y recuperación por Saga/idempotencia.
- Error Problem Details con code; Idempotency-Key v4, huella estable, replay de status/body, retención indefinida (cumple mínimo24h), persistencia tras reinicio. Idempotencia por cliente; misma clave/cuerpo distinto422 y operación en curso409.
- La transacción de creación/cancelación guarda orden, idempotencia, eventos y entregas de stock juntas. PostgreSQL serializa mediante el bloqueo transaccional existente. La tabla adicional no modifica reservas históricas.
- Stock por noche, sin consumir el día de checkout, en carga inicial, reserva, cancelación y bloqueos. REST y AMQP publican cantidades ABSOLUTAS. Confirmación de ambos canales guardada por separado, retry con backoff y lease de worker compartida.
- X-API-Key transitoria; OAuth2 Client Credentials en `POST /api/v2/oauth/token` con scopes y JWT de15min, issuer y audience verificados. No usar credenciales del administrador de la web para Booking.
- Health con semáforo, kill-switch `PROVIDER_DISABLED=true`, rate-limit, correlación, ETag, feed sin PII y diagnóstico de outbox.

Los tipos actuales de la base se publican como SUITE_DELUXE y el plan FLEX_BB; el identificador de propiedad es HTL-KAWSAY-<ID numérico con mínimo4dígitos>. El inventario v2 es por cantidad; las reservas anteriores bloquean conservadoramente todo el alojamiento, respetando la regla histórica del portal. La web v1 consulta reservas v2 antes de crear/modificar una reserva y genera outbox al mutar; el cliente Booking consume v2.

Las claves de recepción son simuladas, sin integración con cerraduras. Una salida crea tarea de limpieza, que debe completarse tras desinfección/inspección antes de asignar de nuevo. No sustituye un PMS físico ni certifica la operación de housekeeping del hotel.

## Diferencias de la guía, informadas antes de implementar

1. Se usa `destino` y la estructura del YAML en POST search; `ciudad` del ejemplo no sustituye el cuerpo canónico. El filtro GET ciudad se admite como compatibilidad de lectura.
2. Respuesta de reserva incluye `external_order_id` y alias deprecado `externalOrderId`, iguales.
3. MISMA clave de cancelación devuelve el body original; una NUEVA clave sobre CANCELLED devuelve yaCancelada=true y el mismo código de reembolso.
4. El OpenAPI original especifica gRPC para stock. Por instrucción explícita de esta entrega se implementan los adaptadores REST y AMQP de la guía Azure, sin editar silenciosamente el YAML. El equipo central debe ratificar esta sustitución de transporte.
5. AMQP usa NODE_ALO_KAWSAY como service_id conforme a la guía Azure; no el literal del perfil gRPC anterior.

## Configuración en el Portal de Azure

App propuesta: kawsay-estancias-alo (sujeta a disponibilidad). Grupo rg-kawsay-estancias-alo, plan plan-kawsay-estancias-alo, B1 Linux, brazilsouth, Node22 LTS, Always On. Startup `node dist/main.js`. El código escucha PORT de Azure y fallback8080 cuando WEBSITE_SITE_NAME está presente.

Secretos que el usuario carga en Web App → Configuración → Variables de entorno, sin poner valores en chats ni Git:

| Variable | Uso |
|---|---|
| DATABASE_URL, DATABASE_SSL=true, DATABASE_CA si corresponde | PostgreSQL existente con TLS verificado |
| ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET | Portal existente |
| API_KEY | Clave transitoria v2 de al menos24caracteres, acordada con Booking |
| BOOKING_API_KEY | Solo si la clave aceptada por Booking es diferente de API_KEY |
| OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET | Cliente Booking; secreto mínimo24caracteres |
| OAUTH_JWT_SECRET | Firma de tokens, mínimo32caracteres, distinto del secreto del cliente |
| RABBITMQ_URL | URL AMQPS actual facilitada por integración, sin copiarla al repositorio |

Configuración no secreta (automatizada por deploy-azure.ps1):

```text
CANONICAL_API_ENABLED=true
NODE_ENV=production
NODE_ID=NODE_ALO_KAWSAY
STOCK_CHANNELS=rest,rabbitmq
EVENT_BUS_MODE=rabbitmq
BOOKING_REST_STOCK_URL=https://booking-core-api.azurewebsites.net/api/v3/inventory/stock
BOOKING_BASE_URL=https://booking-core-api.azurewebsites.net/api/v3
SCM_DO_BUILD_DURING_DEPLOYMENT=false
ENABLE_ORYX_BUILD=false
WEBSITES_CONTAINER_START_TIME_LIMIT=600
```

STOCK_CHANNELS controla realmente los adaptadores; EVENT_BUS_MODE se conserva para el registro de configuración de la guía. Sin canales configurados no se declara sincronización. Se cargan30noches inicialmente; STOCK_INITIAL_DAYS=0 permite pruebas aisladas. Health YELLOW si hay entregas fallidas pendientes; diagnóstico autenticado GET /api/v2/alojamientos/admin/stock/status.

REST: ACK HTTP2xx y JSON no negativo; timeout5s. RabbitMQ: exchange booking.events/topic/durable, routing stock.updated, mensajes persistent/mandatory, publisher confirms. Si no existe cola enlazada se conserva el evento pendiente; confirmar con Booking el binding de su consumidor.

Ambos transportes llevan el MISMO event ID y versión en headers. Entrega al menos una vez: el consumidor debe deduplicar y aplicar versiones por item/date para evitar que una entrega retrasada sobrescriba un snapshot más nuevo. El cuerpo AMQP/REST respeta los ejemplos de la guía. Un publisher confirm no demuestra que Booking haya actualizado su base: la verificación end-to-end requiere observar su stock con el equipo central. Si su consumidor no soporta versión/deduplicación entre canales, acordar un canal autoritativo antes de habilitar ambos sobre la misma caché.

## Preparación y despliegue

1. Ejecutar pruebas: `npm run test:canonical`, `npm run test:api`, `npm run test:unit`, `npm run test:postgres`, `npm run lint`.
2. Aplicar la migración **008_integracion_canonica.sql** en la base destino antes de habilitar v2. `npm run db:migrate` la incluye; nunca ejecutar sin confirmar que DATABASE_URL apunta a la base deseada.
3. `npm run package:azure` compila y crea staging con dependencias de producción; ejecuta npm prune dentro de staging, conservando las dependencias de desarrollo del proyecto.
4. Crear ZIP POSIX con Python: `python scripts/package-azure.py <staging> artifacts/kawsay-azure.zip`. Si se utiliza Azure CLI portátil, su python.exe también sirve. El ZIP no lleva .env, credenciales, datos locales ni scripts de prueba.
5. Con sesión Azure activa: `./scripts/deploy-azure.ps1 -ProvisionOnly` provisiona recursos y deja que el usuario cargue secretos. Se puede pasar -AzureCli con la ruta a az.cmd.
6. Cargados los secretos y aplicada la migración, ejecutar `./scripts/deploy-azure.ps1` para zip deploy asíncrono. La comprobación de secretos consulta solamente nombres, nunca imprime valores.
7. Verificar el health público y ejecutar el flujo canónico contra Azure con un cliente de pruebas y fechas futuras; comprobar en Booking los cambios de stock por ambas noches/canales. No registrar el nodo como integrado antes de esa evidencia.

## Endpoints administrativos adicionales

Requieren alojamientos:admin. Son extensiones documentadas, fuera del archivo canónico original:

- POST /api/v2/alojamientos/admin/stock/load: `{desde,hasta}`; carga snapshots, rango [desde,hasta), máximo30noches.
- POST /api/v2/alojamientos/admin/blocks: `{alojamientoId,fechaInicio,fechaFin,cantidadHabitaciones}`.
- DELETE /api/v2/alojamientos/admin/blocks/{id}: libera bloqueo.
- POST /api/v2/alojamientos/admin/cleaning/{orderId}: registra preparación completada después de inspección.
- GET /api/v2/alojamientos/admin/stock/status: pendientes/fallos por canales.

## Evidencia y límites

Las pruebas locales comprueban respuestas contra los esquemas originales, replay tras reinicio, ausencia de PII en eventos, 30min de cotización, tiempo de health/compra, disponibilidad y compensación. REST usa receptor HTTP local real; RabbitMQ usa un doble de publisher confirms para simular fallo/recuperación. La prueba aislada real del broker es `node scripts/verify-rabbitmq.cjs` con RABBITMQ_URL suministrada fuera del código: crea cola privada temporal y no publica stock ficticio al consumidor central.

Los tiempos locales no garantizan el SLA en Azure: medir con Always On y PostgreSQL desde la región elegida. Azure CLI, autenticación, secretos válidos, conectividad CloudAMQP y consumidor de Booking son requisitos externos. No confundir paquete construido con despliegue publicado ni publisher confirm con confirmación de consumo.

Fuentes primarias: [Node.js en App Service](https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs), [publisher confirms de RabbitMQ](https://www.rabbitmq.com/docs/confirms).
