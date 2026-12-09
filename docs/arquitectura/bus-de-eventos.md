# Bus de eventos de Kawsay Estancias

[Volver a la arquitectura](README.md) · [BFF](bff.md) · [Gateway](gateway.md)

El bus comunica cambios de disponibilidad de Kawsay a Booking. Inventario conserva los eventos en PostgreSQL y un worker los publica en **RabbitMQ alojado en CloudAMQP**. El consumidor de Booking debe recibir los mensajes y actualizar su inventario.

## Flujo del evento

```mermaid
flowchart TD
    I[Cambio real en Inventario] --> T[Transacción con evento y seguimiento]
    T --> O[(Supabase: outbox y stock_deliveries)]
    O --> W[Worker de Inventario]
    W --> F[Feed local de Órdenes por HTTP]
    W --> R[Canal REST hacia Booking]
    W --> E[Exchange booking.events]
    E -->|routing key stock.updated y binding| Q[Cola q.stock.actualizado]
    Q --> C[Consumidor de Booking]
    C --> U[Actualiza inventario y confirma ACK]
    W --> S[Guarda resultados y programa reintentos]
```

El feed local, REST y RabbitMQ son recorridos distintos. El worker realiza primero la ingestión local cuando está pendiente y después intenta los canales configurados. Los eventos pueden volver a intentarse después de un fallo.

## Dónde está cada parte del código

| Función | Archivo y punto de entrada | Qué mostrar |
|---|---|---|
| Construir el cambio de stock | [ms_inventory.cjs, línea 49](../../microservices/runtime/ms_inventory.cjs#L49) | `changes`, fecha, unidades y versión del agregado. |
| Guardar outbox y seguimiento | [ms_inventory.cjs, línea 83](../../microservices/runtime/ms_inventory.cjs#L83) | Inserciones en `outbox` y `stock_deliveries`. |
| Activar el worker | [main.cjs, línea 51](../../microservices/runtime/main.cjs#L51) | El worker corre dentro de `ms_inventory`. |
| Enviar stock por REST | [worker.cjs, línea 10](../../microservices/runtime/worker.cjs#L10) | POST al destino configurado y comprobación de respuesta. |
| Conectarse a RabbitMQ | [worker.cjs, línea 44](../../microservices/runtime/worker.cjs#L44) | `amqp.connect` y canal con confirmaciones. |
| Declarar el exchange | [worker.cjs, línea 55](../../microservices/runtime/worker.cjs#L55) | `booking.events`, tipo `topic`, durable. |
| Publicar | [worker.cjs, línea 68](../../microservices/runtime/worker.cjs#L68) | Etiqueta, cuerpo, persistencia, versión y confirmación. |
| Buscar pendientes | [worker.cjs, línea 109](../../microservices/runtime/worker.cjs#L109) | Consulta de eventos con entregas incompletas. |
| Ingestión local | [worker.cjs, línea 123](../../microservices/runtime/worker.cjs#L123) | Envío al feed de Órdenes. |
| Registrar cada canal | [worker.cjs, línea 139](../../microservices/runtime/worker.cjs#L139) | Actualiza `rest_ack` o `amqp_ack`. |
| Reintentar | [worker.cjs, línea 154](../../microservices/runtime/worker.cjs#L154) | Incrementa intentos y calcula `next_at`. |
| Sondeo del worker | [worker.cjs, línea 170](../../microservices/runtime/worker.cjs#L170) | Intervalo configurable; valor por defecto de 2 segundos mientras el proceso está activo. |
| Recuperación programada | [containerapps-recovery.cjs](../../scripts/containerapps-recovery.cjs) | Logic Apps cada 15 minutos para reactivar dependencias y trabajo durable. |

## Qué significa cada término

| Término | Significado en Kawsay |
|---|---|
| Evento | Aviso de un cambio de disponibilidad por alojamiento, tipo y fecha. |
| Productor | El servicio de Inventario que origina el cambio. |
| Outbox | Registro durable de eventos, junto al cambio de inventario. |
| Worker | Código en segundo plano que busca pendientes y realiza envíos. |
| Broker | RabbitMQ, que recibe y enruta mensajes. |
| CloudAMQP | Proveedor donde está alojado el broker. |
| Exchange | Distribuidor `booking.events`; no es la cola de almacenamiento. |
| Routing key | Etiqueta `stock.updated` usada para enrutar la publicación. |
| Binding | Regla que conecta el exchange con una cola. |
| Cola | `q.stock.actualizado`, donde esperan mensajes destinados al consumidor central. |
| Consumidor | Programa de Booking que debe recibir y procesar el stock. |
| Publisher confirm | Confirmación del broker al publicador. |
| Consumer ACK | Confirmación del consumidor a RabbitMQ tras procesar la entrega correctamente. |
| Reintento | Nuevo intento de entregar un evento pendiente; puede generar duplicados que el consumidor debe manejar. |

La cadena `alojamiento.stock.actualizado` identifica el tipo de evento guardado en la outbox; `stock.updated` es la etiqueta usada al publicar en RabbitMQ. No tienen que ser la misma cadena para cumplir sus funciones.

## Ejemplo de mensaje

Ejemplo didáctico, sin datos de huéspedes:

```json
{
  "service_id": "NODE_ALO_KAWSAY",
  "item_id": "HOTEL-EJEMPLO:SUITE_DELUXE",
  "available_units": 2,
  "date": "2026-12-20"
}
```

Significa que quedan dos unidades para esa noche. El mensaje comunica un valor actual; no ordena restar dos unidades. La publicación añade `messageId`, `correlationId` y la cabecera `stock_version`. El consumidor debe utilizar sus reglas de idempotencia y versión para no aplicar duplicados o cambios obsoletos incorrectamente.

## Qué confirma realmente la base

`stock_deliveries` conserva `rest_ack`, `amqp_ack`, `attempts` y `next_at`. La outbox conserva el evento, el agregado, la versión y el estado de ingestión local.

**`amqp_ack=true` no acredita que Booking haya actualizado su base.** Con el canal RabbitMQ activo indica que el envío recibió confirmación del broker sin un retorno de mensaje no enrutable. Si un canal está desactivado, el worker también marca su indicador para que no bloquee el avance: por eso siempre se debe interpretar el registro junto con `STOCK_CHANNELS`.

Asimismo, `outbox.published_at` se actualiza después de la ingestión local en Órdenes; no demuestra por sí solo que ambos canales externos hayan terminado.

El publicador usa mensajes persistentes y `mandatory: true`, detecta retornos sin ruta y espera publisher confirm. Si falla, mantiene el pendiente y programa el siguiente intento. El ACK final del consumidor pertenece a la aplicación de Booking.

## Acceso al panel y configuración

**Panel:** [RabbitMQ Management en CloudAMQP](https://shark.rmq.cloudamqp.com).

El usuario y la contraseña reales están en el archivo **local y privado** `artifacts/azure-microservices/ACCESO-RABBITMQ-PRIVADO.txt`, en los campos `Usuario:` y `Contrasena:`. Ese archivo está excluido del repositorio. Para una revisión del profesor, el responsable puede iniciar sesión durante la demostración o facilitar acceso por un canal privado autorizado.

La documentación pública no contiene contraseñas ni una URL AMQPS con credenciales. La instancia es compartida y publicar ese acceso comprometería a los demás equipos.

| Variable | Uso |
|---|---|
| `RABBITMQ_URL` | Conexión AMQPS privada del worker de Inventario. |
| `STOCK_CHANNELS` | Canales activos, por ejemplo `rest,rabbitmq`. |
| `BOOKING_REST_STOCK_URL` | Destino HTTP para el canal REST. |
| `BOOKING_API_KEY` | Credencial de servidor para ese destino. |
| `STOCK_POLL_MS` | Intervalo de búsqueda de pendientes con el proceso activo. |

Formato ilustrativo de la conexión, **con marcadores que deben reemplazarse en configuración privada**:

```dotenv
RABBITMQ_URL=amqps://USUARIO:CONTRASENA@HOST/VHOST
STOCK_CHANNELS=rest,rabbitmq
```

En Azure esas variables se inyectan como secretos del contenedor. Cambiar un archivo `.env` local no actualiza automáticamente un despliegue ya publicado. [Asignación de variables al inventario](../../scripts/migrate-azure-subscription.cjs#L29).

## Qué mostrar en el panel

| Pantalla | Qué enseña |
|---|---|
| Connections | Aplicaciones conectadas, no una lista de todos los microservicios. |
| Exchanges → booking.events → Bindings | Enrutamiento hacia las colas. |
| Queues and Streams → q.stock.actualizado | Mensajes pendientes, consumidores y tasas. |
| Ready | Mensajes esperando entrega. |
| Unacked | Entregas todavía no confirmadas por el consumidor. |
| Consumers | Suscripciones de consumidores a la cola. |
| Consumer ack | Ritmo de confirmación de entregas. |

La captura del 9 de diciembre mostró 10.000 mensajes Ready y cero consumidores suscritos. No identifica qué socio produjo cada mensaje y no acredita consumo final. Booking debe revisar su consumidor; no se debe purgar ni borrar la cola compartida para ocultar la acumulación.

## Cómo demostrar sin alterar el negocio

1. Abrir el código de generación del evento en Inventario.
2. Abrir el worker y explicar conexión, exchange y publicación.
3. Mostrar Bindings y los contadores del panel, sin exponer credenciales ni contenido de huéspedes.
4. Comparar las confirmaciones del emisor con el consumo en Booking.

[verify-rabbitmq.cjs](../../scripts/verify-rabbitmq.cjs) implementa una prueba aislada con ruta propia y cola exclusiva temporal. No debe confundirse con una reserva real ni con la actualización final del inventario de Booking. No hace falta ejecutar la prueba para leer esta guía.

## Cómo explicarlo al abrir el código

> Inventario guarda un cambio y su evento en la misma transacción. El worker busca pendientes, registra la ingestión local y publica por los canales habilitados. RabbitMQ distribuye el mensaje mediante el exchange y sus bindings. La cola conserva la entrega hasta que Booking la consume y confirma. Los indicadores del emisor y el procesamiento de Booking son comprobaciones diferentes.
