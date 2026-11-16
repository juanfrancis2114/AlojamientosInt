# Datos de los microservicios en Supabase

El proyecto regional de los microservicios es [Kawsay Alojamientos en São Paulo](https://supabase.com/dashboard/project/amsgqaevfllcrrmhwlfs/editor). Las tablas de cuentas de acceso existentes se conservan en el proyecto original, para mantener los usuarios y sesiones de la web.

En Supabase, abrir Table Editor y cambiar el selector de esquema `public` al esquema del servicio. Para huespedes: **ms_clients → clients**. Las cuentas de inicio de sesion son distintas de las fichas de huespedes y conservan sus tablas existentes.

Tambien se puede abrir SQL Editor y ejecutar, con la cuenta propietaria del proyecto:

```sql
SELECT client_id, nombre, email, identificacion, telefono, created_at
FROM ms_clients.clients
ORDER BY created_at DESC;

SELECT booking_code, external_order_id, hotel_name, start_date, end_date, state, total
FROM ms_orders.orders
ORDER BY created_at DESC;
```

| Esquema | Datos principales |
|---|---|
| ms_catalog | hotels, hotel_media, stay_reviews |
| ms_rooms | room_types, rooms |
| ms_inventory | stock_nights, allocations, room_night_usage, outbox, stock_deliveries |
| ms_orders | orders, idempotency_requests, event_feed |
| ms_clients | clients |
| ms_reception | stays, digital_keys, reception_notifications |
| ms_pricing | rate_plans, nightly_rates, quotes |
| ms_housekeeping | room_readiness, cleaning_tasks |

Se copian todas las tablas de cada base de dominio, incluidos los registros auxiliares `service_records`, claves de idempotencia y confirmaciones de entrega, para conservar la continuidad del sistema. Los IDs no se regeneran. Las claves digitales se conservan cifradas con la clave de recepcion existente.

## Separacion y conexiones

El almacenamiento cambia de ocho bases fisicas en Azure a ocho esquemas dentro del proyecto Supabase. Es **Schema-per-Service**, con un usuario PostgreSQL dedicado y permisos solamente sobre el esquema propietario. Las rutas y payloads del contrato REST siguen iguales. Los servicios siguen ejecutandose en Azure.

Cada usuario dedicado tiene un `search_path` predeterminado, verificado al iniciar el servicio. Las transacciones tambien fijan `SET LOCAL search_path`. No se usa un usuario comun ni se confia en un `SET` de sesion aplicado a un backend prestado del pool. Las verificaciones prueban repetidamente el esquema efectivo y que cada usuario no puede leer los otros servicios. Los permisos de esquema restringen el acceso incluso si una consulta usa un nombre completamente calificado.

No se exponen estas tablas a `anon` ni a `authenticated`. La web llama al backend autorizado; no usa acceso directo desde el navegador a los datos del hotel.

## Procedimiento y respaldo

1. `supabase-probe` verifica acceso.
2. `supabase-prepare` instala esquemas y roles, sin modificar las tablas existentes de public.
3. Publicar imagenes con soporte de `DATABASE_SCHEMA`.
4. `supabase-copy` conserva la configuracion original, pausa todos los escritores, respalda cada tabla en archivos privados ignorados por Git, copia los datos y compara todas las columnas y filas antes de cambiar las conexiones.
5. Reactivar los servicios y verificar datos y API. Si la copia o configuracion falla antes de abrir trafico, se restauran las conexiones originales.

Las bases antiguas de Azure se conservan como respaldo del momento del corte. **No volver a activarlas despues de recibir nuevas operaciones en Supabase sin una migracion inversa**: dejarian de contener las ultimas reservas. El comando de copia rechaza sobrescribir un Supabase ya activo.

Verificacion: `node scripts/verify-supabase-microservices.cjs --data`, `node scripts/verify-azure-services.cjs`, `node scripts/verify-web-azure.cjs`.

## Latencia tras el traslado

La primera migracion al proyecto existente en Estados Unidos midio una compra de 14682 ms. Se creo un proyecto Free en São Paulo (`sa-east-1`) para acercar el almacenamiento a Azure Brasil y trasladar los ocho esquemas con sus mismos IDs. Se agruparon las consultas de proyeccion e inicializacion de inventario, y los pools conservan al menos una conexion abierta por servicio. El gateway comprueba todas las dependencias cada segundo; el endpoint de salud usa exclusivamente esa muestra reciente y responde DOWN si la muestra falla o tiene mas de tres segundos. La comprobacion de que una dependencia caida cambia el estado esta cubierta por `test/gateway-health-cache.cjs`.

Durante el traslado inicial a Estados Unidos se amplio temporalmente el presupuesto interno a 15 segundos. Con São Paulo se restauro a 2500 ms. Las compras auditadas desde esta computadora respondieron 201 en 2198 ms y 1144 ms; una medicion externa posterior supero 3000 ms, por lo que esas muestras no certifican una latencia maxima para cualquier conexion.

Se ejecuto ademas una auditoria desde el entorno de nuestra app en **Azure Brazil South**, sin modificar Booking Central: health 869/58/20 ms, cotizacion 500 ms y **compra 201 en 998 ms**, con replay exacto y cancelacion compensatoria. El informe esta en `artifacts/azure-microservices/azure-regional-audit.json`. Esta es la medicion regional relevante para el integrador situado en Azure Brasil. Son comprobaciones puntuales, no una prueba de carga ni garantia de latencia desde otras redes.

El informe privado `artifacts/azure-microservices/regional-migration-report.json` registra la comparacion exacta de las 84 tablas y 2939 registros al momento del corte. Incluye 72 reservas y 8 huespedes; las auditorias posteriores agregan sus propios registros de prueba cancelados. Las rutas, campos y reglas del contrato se conservan.
