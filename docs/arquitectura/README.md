# Arquitectura de Kawsay Estancias

Kawsay administra alojamientos, disponibilidad, reservas, huéspedes y la operación de recepción. La web y la app móvil usan los mismos servicios de dominio. Booking es un sistema externo que consulta el catálogo y realiza operaciones mediante el API del socio.

La aplicación tiene **ocho microservicios y un gateway en Azure**, un **BFF en Vercel**, datos de dominio en **Supabase** y un bus **RabbitMQ alojado en CloudAMQP**. Actualización documental: **9 de diciembre de 2026**.

## Guía para la exposición

| Apartado | Qué explicar | Código para abrir primero |
|---|---|---|
| [Arquitectura general](#diagrama-del-sistema) | Actores, servicios y proveedores. | [Arranque de los contenedores](../../microservices/runtime/main.cjs#L12) |
| [BFF](bff.md) | Sesión del usuario y adaptación de la interfaz al backend. | [azure-web.ts](../../src/modules/alojamientos/azure-web.ts#L10) |
| [Gateway](gateway.md) | Entrada al dominio, autenticación y enrutamiento. | [gateway.cjs](../../microservices/runtime/gateway.cjs#L29) |
| [Bus de eventos](bus-de-eventos.md) | Outbox, worker, RabbitMQ, colas y confirmaciones. | [worker.cjs](../../microservices/runtime/worker.cjs#L44) |
| [Acceso al panel de RabbitMQ](bus-de-eventos.md#acceso-al-panel-y-configuración) | Cómo mostrar el broker sin publicar las credenciales. | [Configuración del despliegue](../../scripts/migrate-azure-subscription.cjs#L29) |
| [App móvil y migración a MAUI](app-movil-maui.md) | MVVM, XAML, navegación, sesión, reservas y APK. | [MauiProgram.cs](../../SocioMobileApp/MauiProgram.cs#L8) |

## Diagrama del sistema

![Arquitectura de Kawsay con web y app móvil, BFF, gateway, ocho servicios, Supabase y bus de eventos](arquitectura.svg)

Las flechas indican solicitudes o envíos. Las respuestas HTTPS regresan por la misma conexión. El catálogo de la app móvil consulta directamente el gateway; las acciones del cliente utilizan el BFF. Booking puede invocar directamente el gateway con las credenciales de integración.

## Responsabilidades de los servicios

| Servicio | Qué hace | Esquema de Supabase | Implementación |
|---|---|---|---|
| Catálogo | Nombre, ciudad, dirección, fotos, servicios y reseñas. | `ms_catalog` | [ms_catalog.cjs](../../microservices/runtime/ms_catalog.cjs) |
| Habitaciones | Tipos, capacidad y unidades físicas. | `ms_rooms` | [ms_rooms.cjs](../../microservices/runtime/ms_rooms.cjs) |
| Inventario | Cupos por noche, asignaciones, bloqueos y eventos de stock. | `ms_inventory` | [ms_inventory.cjs](../../microservices/runtime/ms_inventory.cjs) |
| Precios | Tarifas, cotizaciones y condiciones del canal. | `ms_pricing` | [ms_pricing.cjs](../../microservices/runtime/ms_pricing.cjs) |
| Órdenes | Compra, cancelación, idempotencia y coordinación de la Saga. | `ms_orders` | [ms_orders.cjs](../../microservices/runtime/ms_orders.cjs) |
| Clientes | Fichas de huéspedes y prevención de duplicados. | `ms_clients` | [ms_clients.cjs](../../microservices/runtime/ms_clients.cjs) |
| Recepción | Llegada, salida, estancias y avisos de check-in. | `ms_reception` | [ms_reception.cjs](../../microservices/runtime/ms_reception.cjs) |
| Limpieza | Preparación de habitaciones y tareas de limpieza. | `ms_housekeeping` | [ms_housekeeping.cjs](../../microservices/runtime/ms_housekeeping.cjs) |

Cada servicio es propietario de su esquema y utiliza una conexión con permisos propios. Las cuentas de acceso de la web se gestionan en la capa de identidad existente; son distintas de las fichas de huéspedes de `ms_clients`.

## Cómo se procesa una reserva

1. La interfaz consulta disponibilidad y cotización a través del BFF.
2. El BFF adapta los datos, valida la sesión cuando corresponde y llama al gateway.
3. El gateway dirige la operación a los servicios de dominio.
4. Órdenes coordina precios, cliente e inventario. La Saga conserva decisiones y permite recuperar o compensar operaciones; no es una única transacción SQL compartida entre todos los servicios.
5. Inventario registra los cambios y sus eventos en la base. El worker intenta comunicar el stock a Booking por REST y RabbitMQ.
6. La interfaz recibe la reserva confirmada o un error. Un timeout de compra requiere comprobar el resultado o reintentar con la misma clave de idempotencia.

La consulta de disponibilidad y la creación de una reserva requieren respuestas del API. Los avisos de stock son asíncronos y pueden procesarse después: esa diferencia explica la consistencia eventual entre Kawsay y Booking.

## Dónde se ejecuta cada componente

| Proveedor | Función |
|---|---|
| Vercel | Web React y servidor NestJS con identidad y BFF. |
| Azure Container Apps | Gateway y ocho microservicios en Chile Central, configurados con réplicas mínimas 0 y máximas 1. |
| Docker Hub | Almacena las imágenes privadas que descarga Azure. |
| Supabase | PostgreSQL de los dominios en São Paulo; la identidad conserva su proyecto existente. |
| CloudAMQP | Aloja RabbitMQ para el bus compartido. |
| Azure Logic Apps | Recuperación programada cada 15 minutos para reactivar trabajo durable. |

Una carpeta llamada `jobs` no es un requisito del bus. En Kawsay el publicador está en `microservices/runtime/worker.cjs`, dentro de Inventario. Tampoco es un Azure Job: la recuperación actual utiliza Logic Apps.

## Código de entrada y contratos

- [Montaje del BFF en `/api/v2/web`](../../src/main.ts#L93).
- [Arranque del gateway en `/api/v2`](../../microservices/runtime/main.cjs#L12).
- [Rutas canónicas del socio](../../src/modules/alojamientos/canonical-router.ts#L12).
- [Contrato OpenAPI del socio](../../contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml).
- [Transporte HTTP entre servicios](../../microservices/runtime/shared.cjs#L253).
- [Cliente móvil y destinos HTTP](../../SocioMobileApp/Core/ApiService.cs).

El nombre `rpc` del transporte interno representa comandos HTTP/JSON; no implica un listener gRPC. La versión del contrato, la ruta `/api/v2` y la versión de una imagen Docker son conceptos distintos.

## Verificación y límites de la integración

La migración del 8 de diciembre verificó las lecturas del gateway y los ocho accesos a base. Las comprobaciones y sus límites están en [el informe de migración](../MIGRACION-AZURE-RDA3.txt) y [el cuaderno de auditoría](../../entrega-auditoria-reto2/CUADERNO-AUDITORIA-ACTUALIZADO-2026-12-08.pdf).

La captura posterior del panel mostró `q.stock.actualizado` con **10.000 mensajes Ready y 0 consumidores**. Esa observación indica que no había un consumidor suscrito en ese momento, aunque los mensajes pudieran haber llegado al broker. No debe presentarse como sincronización completa con Booking. La notificación externa de check-out continúa dependiendo de un contrato confirmado por Booking.

## Explicación breve para presentar

> Kawsay divide el dominio en ocho microservicios. El BFF adapta las solicitudes de la web y la app; el gateway autentica y distribuye las operaciones. Cada servicio conserva sus datos en su esquema de Supabase. Inventario guarda eventos en una outbox y un worker los envía al bus RabbitMQ para que Booking actualice su disponibilidad. La confirmación del broker y el procesamiento final de Booking se comprueban por separado.
