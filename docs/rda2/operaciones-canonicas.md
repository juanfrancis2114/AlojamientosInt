# Matriz completa del contrato canónico 2.2.0

Generada desde el YAML adjunto, sin cambiar sus rutas ni operationId. Prefijo de despliegue propuesto: /api/v2. Roles/scopes exactos se conservan en el YAML; un alias delega al mismo caso de uso.

| Operación | Ruta | Dueño / composición | Alias deprecado |
|---|---|---|---|
| `getHealth` | `GET /alojamientos/health` | gateway (salud compuesta) | No |
| `getPromotionContract` | `GET /alojamientos/promociones/contrato` | ms_pricing | No |
| `putPromotionContract` | `PUT /alojamientos/promociones/contrato` | ms_pricing | No |
| `listOutboxEvents` | `GET /alojamientos/eventos` | ms_orders (feed global) | No |
| `listAlojamientos` | `GET /alojamientos` | ms_catalog | No |
| `searchAlojamientos` | `POST /alojamientos/search` | ms_catalog | No |
| `listCategorias` | `GET /alojamientos/categorias` | ms_catalog | No |
| `quoteAvailability` | `POST /alojamientos/availability` | ms_pricing + ms_inventory | No |
| `createOrder` | `POST /alojamientos/orders/create` | ms_orders | No |
| `listOrders` | `GET /alojamientos/orders` | ms_orders | No |
| `getOrder` | `GET /alojamientos/orders/{orderId}` | ms_orders | No |
| `cancelOrder` | `POST /alojamientos/orders/{orderId}/cancel` | ms_orders | No |
| `checkInOrder` | `POST /alojamientos/orders/{orderId}/check-in` | ms_reception + ms_orders | No |
| `setEarlyCheckin` | `PUT /alojamientos/orders/{orderId}/early-checkin` | ms_reception + ms_orders | No |
| `checkOutOrder` | `POST /alojamientos/orders/{orderId}/checkout` | ms_reception + ms_orders | No |
| `listMyReservations` | `GET /alojamientos/reservations` | ms_orders | No |
| `getAlojamiento` | `GET /alojamientos/{id}` | ms_catalog | No |
| `listHabitaciones` | `GET /alojamientos/{id}/habitaciones` | ms_rooms + ms_pricing + ms_inventory | No |
| `getAvailability` | `GET /alojamientos/{id}/availability` | ms_pricing + ms_inventory | No |
| `getInventorySnapshot` | `GET /alojamientos/{id}/inventario` | ms_inventory + ms_pricing | No |
| `listResenas` | `GET /alojamientos/{id}/resenas` | ms_catalog | No |
| `createResena` | `POST /alojamientos/{id}/resenas` | ms_catalog | No |
| `listCategorias_alojamientos_tipos` | `GET /alojamientos/tipos` | ms_catalog | Sí |
| `getAvailability_alojamientos_id_disponibilidad` | `GET /alojamientos/{id}/disponibilidad` | ms_pricing + ms_inventory | Sí |
| `listResenas_alojamientos_id_reviews` | `GET /alojamientos/{id}/reviews` | ms_catalog | Sí |
| `createResena_alojamientos_id_reviews` | `POST /alojamientos/{id}/reviews` | ms_catalog | Sí |
| `createOrder_alojamientos_reservas` | `POST /alojamientos/reservas` | ms_orders | Sí |
| `createOrder_alojamientos_id_reservations` | `POST /alojamientos/{id}/reservations` | ms_orders | Sí |
| `getOrder_alojamientos_reservas_id` | `GET /alojamientos/reservas/{id}` | ms_orders | Sí |
| `getOrder_alojamientos_reservations_reservationId` | `GET /alojamientos/reservations/{reservationId}` | ms_orders | Sí |
| `cancelOrder_alojamientos_reservas_id_cancel` | `POST /alojamientos/reservas/{id}/cancel` | ms_orders | Sí |
| `cancelOrder_alojamientos_reservations_reservationId_cancel` | `POST /alojamientos/reservations/{reservationId}/cancel` | ms_orders | Sí |
| `checkInOrder_alojamientos_reservas_id_checkin` | `POST /alojamientos/reservas/{id}/checkin` | ms_reception + ms_orders | Sí |
| `checkInOrder_alojamientos_reservations_reservationId_checkin` | `POST /alojamientos/reservations/{reservationId}/checkin` | ms_reception + ms_orders | Sí |
| `checkOutOrder_alojamientos_reservas_id_checkout` | `POST /alojamientos/reservas/{id}/checkout` | ms_reception + ms_orders | Sí |
| `checkOutOrder_alojamientos_reservations_reservationId_checkout` | `POST /alojamientos/reservations/{reservationId}/checkout` | ms_reception + ms_orders | Sí |
