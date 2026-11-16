# Alojamientos: siete microservicios y sus imágenes Linux

Implementación independiente del portal NestJS anterior. Cada servicio es un proceso Node, posee una base PostgreSQL diferente y se comunica con los demás por HTTP autenticado. No comparte tablas ni ejecuta SQL en la base de otro servicio. El gateway reutiliza los esquemas y rutas del contrato canónico 2.2.0, con los aliases originales.

| Imagen local (tag 2.2.0) | Proceso | Base exclusiva |
|---|---|---|
| kawsay-local/alojamientos-ms_catalog | Catálogo y reseñas | alojamientos_catalog |
| kawsay-local/alojamientos-ms_rooms | Tipos y habitaciones físicas | alojamientos_rooms |
| kawsay-local/alojamientos-ms_inventory | Cupo habitación/noche, bloqueos y outbox REST/AMQP | alojamientos_inventory |
| kawsay-local/alojamientos-ms_orders | Órdenes, idempotencia, Saga interna y feed | alojamientos_orders |
| kawsay-local/alojamientos-ms_reception | Check-in, checkout, claves cifradas y consumos | alojamientos_reception |
| kawsay-local/alojamientos-ms_pricing | Tarifas, restricciones, cotizaciones30min y B2B | alojamientos_pricing |
| kawsay-local/alojamientos-ms_housekeeping | Limpieza, desinfección, inspección y readiness | alojamientos_housekeeping |
| kawsay-local/alojamientos-gateway | REST público /api/v2/alojamientos, OAuth2 y API key | Sin base propia |

También se construye alojamientos-postgres para pruebas locales: un servidor con siete bases y siete usuarios/passwords distintos. Es soporte local, no un octavo servicio del negocio. En Azure las imágenes de aplicación esperan PostgreSQL externo persistente; no alojar datos en el filesystem efímero de las apps.

## Arrancar con Docker Desktop

Requiere motor Linux, Docker Compose y puerto3000 libre. Desde booking-prototipo:

```powershell
node scripts/prepare-microservices.cjs
docker compose --env-file .env.microservices -f compose.microservices.yml up -d --build
```

El generador crea `.env.microservices` privado, ignorado por Git/Docker. Nunca lo subas a Docker Hub. Los secretos se proporcionan al ejecutar los contenedores, no al construir imágenes. Solo se publica el gateway:

```text
http://localhost:3000/api/v2/alojamientos/health
http://localhost:3000/api/v2/alojamientos
http://localhost:3000/api/v2/openapi.json
```

Los puertos de PostgreSQL y de los siete servicios no se publican al host. Cada servicio tiene /health interno y /command autenticado con MICROS_INTERNAL_KEY. Las claves de firma OAuth/API key solo llegan al gateway; inventario recibe credenciales de Booking/RabbitMQ y recepción una clave de cifrado independiente.

La inicialización SQL se ejecuta solo sobre un volumen PostgreSQL NUEVO. Las siguientes ejecuciones conservan datos. Cambiar passwords en `.env.microservices` no cambia automáticamente passwords de un volumen ya inicializado: hacerlo mediante migración de credenciales, sin borrar datos.

Para detener contenedores conservando las bases:

```powershell
docker compose --env-file .env.microservices -f compose.microservices.yml down
```

## Construcción y exportación

```powershell
./scripts/docker-images.ps1 -Action build
./scripts/docker-images.ps1 -Action save
```

El segundo comando exporta **las siete imágenes y el gateway** a `artifacts/alojamientos-microservicios.tar`. No incluye datos, contraseñas de contenedores ni la imagen de PostgreSQL. Se importa con:

```powershell
docker load -i artifacts/alojamientos-microservicios.tar
```

Todas son Linux/amd64, Node22 y usuario node sin root. Build multi-stage, compilación mínima del gateway/validadores y dependencias de runtime separadas de herramientas de desarrollo. Cada imagen tiene SERVICE_NAME definido y puede arrancar por separado.

## Docker Hub y Azure

Antes de publicar, elige tu namespace real de Docker Hub, etiqueta y visibilidad. `kawsay-local` es un nombre LOCAL de ejemplo, no una cuenta creada ni un repositorio publicado. La construcción/exportación no sube nada a Internet.

Con tu cuenta autenticada y publicación autorizada:

```powershell
docker login
./scripts/docker-images.ps1 -Action build -Namespace TU_USUARIO
./scripts/docker-images.ps1 -Action push -Namespace TU_USUARIO
```

En Azure no se sube el archivo Dockerfile ni se sube directamente el TAR a la Web App: se configura cada aplicación para extraer su imagen desde el registry. Publicar imágenes no crea ni detiene el coste del alojamiento.

Para App Service Linux:

- Siete Web Apps de servicio más una de gateway, con sus respectivas imágenes. Pueden compartir un plan compatible, sujeto a memoria/CPU suficientes; no crear siete B1 automáticamente. Medir consumo antes de fijar el tamaño y SLA.
- Puerto del contenedor8080; configurar WEBSITES_PORT=8080 en el modelo clásico, o target/container port8080 si se utiliza el modelo sidecar de Azure.
- Solo el gateway debe ser la entrada pública de negocio. Configurar acceso/red de los servicios internos y HTTPS para sus URLs, además de la credencial m2m; /command nunca es anónimo.
- Definir MS_CATALOG_URL, MS_ROOMS_URL, MS_INVENTORY_URL, MS_ORDERS_URL, MS_RECEPTION_URL, MS_PRICING_URL y MS_HOUSEKEEPING_URL con los hosts reales. Las direcciones http://ms_…:8080 son DNS de Docker Compose, no direcciones de Azure.
- Cada servicio recibe SOLO su DATABASE_URL, su usuario de DB y DATABASE_SSL=true (más DATABASE_CA si corresponde). Aplicar common.sql, su ms_*.sql y microservices/sql/runtime.sql con un migrador antes del arranque.
- El gateway recibe API_KEY, OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET y OAUTH_JWT_SECRET. Todos comparten MICROS_INTERNAL_KEY para RPC privado. Recepción recibe RECEPTION_ENCRYPTION_KEY diferente, sin compartir la firma OAuth.
- Inventario recibe STOCK_CHANNELS=rest,rabbitmq, NODE_ID, BOOKING_REST_STOCK_URL, BOOKING_API_KEY y RABBITMQ_URL (AMQPS). Configurar secretos en Azure, no en la imagen ni el chat.
- Mantener servicios encendidos durante pruebas: en particular ms_inventory procesa el outbox y ms_orders recupera decisiones incompletas. Pararlos interrumpe esa recuperación hasta el siguiente arranque.

Para una plataforma con ingress interno como Container Apps también pueden usarse las mismas imágenes. Cambiar el servicio de hospedaje respecto al B1 exigido por la guía requiere acordarlo con cátedra. No se provisionan recursos de Azure desde el build o el compose local.

## Consistencia y recuperación

Orders persiste intención/idempotencia y decisión. Inventory prepara una allocation HELD mediante locks por tipo/noche y consumo por habitación física. Orders persiste COMMIT, confirma allocation y solo entonces responde201. Los reintentos conservan identidad y precio. No hay transacción SQL entre bases.

Si una compra queda interrumpida, ms_orders revisa intenciones de más de30segundos: COMMIT confirma; UNDECIDED pasa a ABORT y libera. Inventory registra tombstones para que un prepare tardío no reactive una intención abortada. Las liberaciones ABORT pendientes se reintentan aun cuando la respuesta de error ya quedó idempotente. Una cancelación de Saga restaura el cupo una sola vez y registra reembolso100%; el sistema no ejecuta un cargo bancario real.

Inventory guarda snapshot absoluto por noche y outbox en la misma transacción. Worker con lease, confirmaciones separadas REST/RabbitMQ y retry. El feed agregado de Orders deduplica event ID y usa contador transaccional sin saltos. Los payloads públicos no contienen documentos ni contactos. Booking debe deduplicar y aplicar versiones por item/date cuando se habilitan ambos canales, para evitar snapshots retrasados entre transportes; headers llevan ID/versión.

Recepción exige asignación de inventory y habitación READY. Checkout revoca claves y crea tarea durable en housekeeping. Limpiar/inspeccionar libera bloqueos y vuelve a READY; conflictos con llegadas previstas se registran como incidencia, sin descontar dos veces la misma habitación. Las claves digitales son de demostración, sin conexión a una cerradura física. Los JWT CLIENTE deben proceder de un emisor de confianza y corresponder al propietario: OAuth de servicio no permite suplantar a un huésped para reseñar.

El catálogo inicial es demostrativo (HTL-KAWSAY-001) y solo se crea si SEED_DEMO=true. El portal anterior y su base no se migran automáticamente a estas siete bases; los históricos necesitan un ETL explícito antes de reemplazar producción. No usar estas imágenes para sobreescribir a ciegas la web publicada.

## Verificación

```powershell
npm run test:microservices
node scripts/verify-docker-microservices.cjs
```

La primera prueba levanta ocho procesos con siete PostgreSQL WASM independientes: compra concurrente, Saga, recepción, housekeeping, feed, replay tras reinicio y fallo de un servicio. REST usa receptor real local; RabbitMQ usa doble de publisher confirms para fallos controlados.

La segunda se ejecuta con Compose levantado: inspecciona imágenes sin secretos/no root, siete bases PostgreSQL16 reales y aislamiento de credenciales, health, cotización, reserva y compensación a través de los contenedores. Genera artifacts/docker-microservices-report.json. No demuestra por sí sola la recepción del stock en el Booking externo: esa prueba requiere credenciales, registro y conectividad reales del equipo central.
