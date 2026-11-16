# Cancelaciones y cantidad de habitaciones

La especificación recibida mantiene el contrato canónico v2.2.0. No se alteran sus rutas, campos ni esquemas.

## Cancelación

`POST /api/v2/alojamientos/orders/{orderId}/cancel` ya implementaba autenticación, clave UUIDv4, rechazo de propiedades extra, resolución por UUID/`external_order_id`/código local, estados 404 y 409, reembolsos con Money exacto, código `REF-HTL-` estable y restitución de inventario por cada noche.

Se corrigió el guardado de `payment_reference`, que se recibía pero no se conservaba en la instantánea de la orden. Permite resolver también un `BKG-…` si Booking lo envía en ese campo o en `saga_id`. No se presupone que sea el campo que utiliza Booking: el equipo central debe confirmarlo. Código nunca recibido: 404. Referencia compartida por distintas órdenes: 409, sin cancelar una orden arbitraria.

Repetir **la misma clave y el mismo cuerpo** devuelve la respuesta original y `Idempotent-Replayed: true`, de acuerdo con el contrato de idempotencia. Volver a cancelar una orden cancelada con una **clave nueva** devuelve `yaCancelada: true` con el mismo reembolso y sin duplicar la liberación de cupos. Se conserva la distinción contractual entre compensación de Saga y cancelación del cliente.

## Cantidad de habitaciones

En el panel, Alojamientos → Editar → **Habitaciones totales** permite un valor entero de 1 a 50. No es el cupo libre de una fecha concreta.

El inventario valida y bloquea las filas correspondientes antes de modificar la capacidad. Para reducir, solo retira unidades activas sin uso nocturno actual/futuro ni estado ocupado o pendiente de preparación. No borra físicamente habitaciones ni reservas históricas. Si no hay suficientes unidades retirables, responde 409 con una explicación. Los aumentos crean unidades con identificadores propios. Las noches futuras existentes y las nuevas consultas reflejan la cantidad; se encola la actualización de stock.

La operación es recuperable mediante reintento: incluso si el catálogo físico ya cambió, el inventario vuelve a reconciliar sus noches con la cantidad solicitada. No cambia el aforo por unidad, el precio ni los IDs de reservas existentes.

El texto genérico «Habitacion disponible» se migró idempotentemente a **Habitación simple** en `ms_rooms.room_types.name`, y el alta de nuevos alojamientos usa ese nombre. El identificador contractual del tipo no cambia.

## Evidencia de verificación

`node test/microservices.cjs`: 112 comprobaciones aprobadas contra ocho bases aisladas y nueve procesos. Incluye reembolso del cliente dentro de ventana, ausencia de reembolso fuera de ventana, compensación de Saga, rechazo de cancelación tras llegada/salida, todos los identificadores locales, BKG recibido, idempotencia y cantidades por noche. También verifica aumentar habitaciones con reservas, retirar únicamente libres y responder 409 cuando la reducción afectaría una reserva.

Compilación y lint aprobados. Los 25 controles individuales de Azure pasaron tras actualizar `ms_rooms`, `ms_inventory`, `ms_orders` y gateway con la etiqueta `2.2.3-capacidad-20261112`. El endpoint público del alojamiento de prueba devuelve «Habitación simple».
