# Pruebas de microservicios — 9 de noviembre de 2026

Resultado: los ocho microservicios y el gateway aprobaron las comprobaciones ejecutadas. El nodo Azure termino con HTTP200 HEALTHY/GREEN. Las pruebas no certifican el check-in de una reserva real creada en el Orquestador de Booking Central.

## Cobertura por servicio

| Servicio | Prueba individual en Azure | Flujos comprobados |
|---|---|---|
| ms_catalog | Health PostgreSQL, lectura de catalogo, comando sin credencial401 | Catalogo/busqueda en Azure; resenas verificadas en entorno aislado |
| ms_rooms | Health PostgreSQL, lectura de habitaciones y tipos, comando sin credencial401 | Cotizaciones/reservas en Azure; asignacion fisica en entorno aislado |
| ms_inventory | Health PostgreSQL, snapshot por noche, comando sin credencial401 | Descuento/restauracion de cupo,409 OUT_OF_STOCK en Azure; competencia por ultimo cupo y bloqueos en entorno aislado |
| ms_orders | Health PostgreSQL, lectura autenticada, comando sin credencial401 | Reserva201, replay, compensacion/cancelacion en Azure; recuperacion tras reinicio en entorno aislado |
| ms_reception | Health PostgreSQL, lectura de notificaciones, comando sin credencial401 | Panel y control de acceso en Azure; check-in, early check-in, claves y checkout en entorno aislado |
| ms_pricing | Health PostgreSQL, lectura de planes, comando sin credencial401 | Precio y cotizacion en Azure; IVA15%, tasa municipal y congelacion30min en entorno aislado |
| ms_housekeeping | Health PostgreSQL, lectura de tareas, comando sin credencial401 | Ocupacion READY, checkout, limpieza/desinfeccion y vuelta a READY en entorno aislado |
| ms_clients | Health PostgreSQL, consulta de ficha, comando sin credencial401 | GET404/200, POST201, deduplicacion, identidad contradictoria409 y client_id vinculado a orden en Azure |
| gateway | Health200 y API publica Azure | API key/OAuth/scopes, catalogo, busqueda, cotizacion, compras, clientes y panel |

## Ejecuciones y evidencia

- `node test/microservices.cjs`:64 comprobaciones aprobadas, ocho bases PostgreSQL WASM aisladas y nueve procesos; salida0. Usa receptor HTTP real local para stock y check-in, y doble de RabbitMQ con publisher confirms. Incluye concurrencia, errores de scope, fallos de transporte y salud ante caida de un servicio.
- `node test/checkin-notifications.cjs`:aprobada.401 deja pendiente, ACK de ATRACCIONES no confirma, ACK correcto confirma; clave, payload, ruta v2 e Idempotency-Key se conservan en los reintentos.
- `node scripts/verify-azure-services.cjs`:25 comprobaciones individuales aprobadas en Azure. Cada servicio consulta su base y exige la credencial interna. La consulta de cliente inexistente puede devolver404; es un resultado de dominio valido, no un fallo de conexion.
- Auditoria HTTPS canonica contra Azure: health HEALTHY/GREEN, mediciones externas calientes961/336/586ms, catalogo/busqueda/cotizacion conformes al esquema; compra201 en484ms; replay exacto y compensacion100% aprobados.
- `node scripts/verify-azure-capacity.cjs`:agotamiento de dos habitaciones devuelve409 OUT_OF_STOCK; cancelar repetidamente devuelve la misma respuesta o yaCancelada:true. Cupo de auditoria restaurado.
- `node scripts/verify-azure-clients.cjs`:15 comprobaciones funcionales aprobadas en Azure, incluyendo reserva con ID de huesped real y su cancelacion.
- Estado final observado: health HTTP200 HEALTHY/GREEN, latencia interna reportada260ms; outbox REST/RabbitMQ pending0/failed0.

Reportes JSON privados, sin claves en su contenido: `artifacts/microservices-test-report.json`, `artifacts/azure-microservices/services-audit.json`, `clients-audit.json` y `capacity-audit.json`.

La primera ejecucion del test de capacidad encontro409 por una identidad de prueba reutilizada con otro correo. Se corrigio el fixture para usar documento/correo unicos; la repeticion aprobo. No se relajo la deduplicacion de clientes.

Se corrigio el cierre del test local para no esperar otra vez el evento exit de un proceso que ya termino por senal. Esta ejecucion final termino normalmente, sin dejar servidores auxiliares de prueba. No se alteraron recursos de Azure ni reglas de negocio durante esta ronda de pruebas.

## Limite de integracion externa

No se repitio la prueba negativa contra Booking Central que anteriormente acepto una clave invalida y devolvio vertical ATRACCIONES. El callback de check-in se verifico con receptor controlado y PostgreSQL aislado; no se marco como aprobado el E2E de una reserva creada desde Booking Central. Ese escenario requiere coordinacion con el equipo integrador y validar la llegada sobre la reserva y el nodo correctos.

El stock si tuvo ACK de ambos canales en las pruebas Azure: el worker dejo0 pendientes y0 fallidos. Eso acredita transporte y ACK, no toda la Saga de compra iniciada desde la interfaz central.
