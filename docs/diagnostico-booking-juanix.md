# Prueba de visibilidad en Booking — 13 de noviembre de 2026

Comprobación de lectura contra Booking Central, sin crear huéspedes ni reservas.

- Hotel: PRUEBA JUEVES JUANIX, Guayaquil.
- ID local: `HTL-KAWSAY-197406762019A1F0`.
- Nodo registrado por Booking: `NODE_ALO_KAWSAY_E_FCKP` (identificador observado; no sustituir por el NODE_ID local).
- Booking devuelve el hotel en su catálogo, página 3 con límite 50, y declara nuestro nodo conectado con 5 alojamientos.
- `POST /api/v2/alojamientos/search` devuelve HTTP 200 e incluye el hotel con destino Guayaquil, fechas 2026-11-15 a 2026-11-17, 4 adultos y 2 habitaciones.

Petición reproducible a Booking Central, con `Content-Type: application/json` y `X-Device-Fingerprint`:

```json
{
  "destino": "Guayaquil",
  "dates": { "checkin": "2026-11-15", "checkout": "2026-11-17" },
  "adultos": 4,
  "ninos": 0,
  "habitaciones": 2
}
```

## Diferencias que debe revisar Booking

La búsqueda devuelve `disponibilidad.available_rooms: 3`, pero `habitaciones: 1` en la tarjeta normalizada y `disponibilidad.total_price: 119`. Nuestra disponibilidad canónica para 2 habitaciones devuelve subtotal `200.00`, IVA `30.00`, tasa municipal `8.00`, total `238.00`. Los USD119 coinciden con una sola habitación para dos noches con impuestos. No se ha confirmado si el detalle o el checkout central recalculan correctamente; no certificar el flujo de compra hasta comprobarlo.

El catálogo canónico local no contiene el número de habitaciones en su tarjeta; la capacidad real está en `/alojamientos/{id}/habitaciones` y el cupo por fecha en `/alojamientos/availability`. Revisar el adaptador central y sus valores por defecto, sin alterar el contrato canónico ni sustituir stock real por una constante.

El Swagger central publica `DatesDto.start_date/end_date`, pero el servidor de búsqueda rechaza esos campos y exige `dates.checkin/checkout`. La petición anterior usa los campos aceptados por el servidor. Se deja registrada esta discrepancia; no se ha modificado el contrato local.

Script: `node scripts/inspect-booking-catalog.cjs`. Evidencia local: `artifacts/azure-microservices/booking-search-diagnostic.json`. La aparición en la API no verifica por sí sola los filtros o la paginación del frontend de Booking.
