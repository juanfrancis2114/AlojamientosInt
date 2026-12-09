# RabbitMQ y estado comprobado — 16 de noviembre de 2026

## Actualización — 18 de noviembre de 2026

El broker pasó a 19 conexiones activas de un máximo de 20. Se completó la prueba AMQPS real desde Azure Brasil Sur: negociación TLS, comprobación de `booking.events`, publicación con publisher confirm, entrega y consumo de un mensaje propio en una cola exclusiva temporal y eliminación de esa cola al terminar. No se publicó stock ficticio ni información de huéspedes. El informe privado `rabbitmq-azure-audit.json` registra `publisherConfirm:true` y `privateQueueDelivery:true`.

También se comparó la configuración activa: inventario tiene `EVENT_BUS_MODE=rabbitmq`, `STOCK_CHANNELS=rest,rabbitmq` y el broker esperado tanto en App Service como en Container Apps. Gateway declara ambos canales y delega la publicación a inventario; no necesita abrir su propia conexión al broker. La prueba confirma conectividad y entrega aislada, no una reserva E2E nueva ni una ampliación del límite del plan. El riesgo de volver a 20/20 persiste.

Las observaciones de bloqueo que siguen son el diagnóstico histórico del 16 de noviembre, no el resultado de la prueba completada el 18.

El bus compartido de Booking está en CloudAMQP. El panel RabbitMQ Management responde en `https://shark.rmq.cloudamqp.com`. La conexión AMQPS usa credenciales privadas y no debe publicarse. Un archivo de acceso local, excluido de Git, se genera en `artifacts/azure-microservices/ACCESO-RABBITMQ-PRIVADO.txt` después de comprobar que la autenticación HTTP funciona.

## Evidencia actual

- Los ocho microservicios de Azure y el gateway pasaron 25 comprobaciones de salud, protección y lecturas de dominio.
- Los nueve Container Apps tienen mínimo cero y máximo una réplica; se comprobaron catálogo, habitaciones y health agregado.
- El API de stock declara canales `rest,rabbitmq`, cero eventos pendientes y cero fallidos. Son estados de entrega existentes; no prueban por sí solos una conexión AMQP nueva.
- El panel del broker respondió HTTP 200 con RabbitMQ 4.3.6 y 20 conexiones activas.
- El límite consultado del virtual host es `max-connections: 20` y `max-queues: 150`. Las 20 conexiones disponibles están ocupadas.
- Se verificó el binding `booking.events` → routing key `stock.updated` → cola `q.stock.actualizado`.
- La prueba AMQPS directa local agotó el tiempo de espera. La prueba desde Azure llegó al broker, pero este cerró la apertura de conexión. La ocupación 20/20 es un bloqueo de capacidad confirmado por el panel; no se certificó publisher confirm ni entrega de prueba nueva.

No se han cerrado conexiones de otros equipos, purgado colas, borrado mensajes, creado reservas ni publicado stock ficticio para lograr un resultado visual.

## Qué falta

El administrador del broker debe identificar y cerrar únicamente conexiones que ya no se utilicen o ampliar capacidad. No se deben crear conexiones decorativas para representar servicios. Tras disponer de cupo, ejecutar `rabbitmq-audit`: utiliza un routing key único y una cola privada temporal, espera publisher confirm, consume solo su mensaje de verificación y elimina su propia cola al finalizar. Si no hay cupo, se informa del bloqueo en lugar de declarar éxito.

## Qué debe verse en cada plataforma

En Azure aparecen catálogo, habitaciones, inventario, órdenes, clientes, recepción, precios, limpieza y gateway. En RabbitMQ aparecen exchanges, colas, bindings, conexiones y mensajes. En el flujo actual, inventario publica cambios de stock; no todos los servicios son consumidores permanentes de RabbitMQ. Un servicio en escala cero no puede mantener una conexión abierta. El callback de check-in utiliza REST y no debe inventarse una cola para mostrarlo.

Archivos privados de evidencia: `services-audit.json`, `containerapps-audit.json`, `rabbitmq-management-audit.json`, `rabbitmq-azure-audit.json`, bajo `artifacts/azure-microservices/`.
