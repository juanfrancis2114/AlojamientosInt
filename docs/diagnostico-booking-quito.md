# Alojamiento omitido en búsqueda — 2026-11-13

Se reprodujo una búsqueda de Quito, 2026-11-17 a 2026-11-20, 1 adulto y 1 habitación, mediante lecturas y cotizaciones sin crear reservas.

Hotel: **PRUEBA FINAL 2 JUAN**, ID `HTL-KAWSAY-73330C559FFB73C1`.

1. Nuestro `POST /api/v2/alojamientos/search` responde 200 e incluye tanto Kawsay Quito Demo como PRUEBA FINAL 2 JUAN.
2. Nuestro `POST /api/v2/alojamientos/availability` confirma `estaDisponible: true`, `habitacionesRemanentes: 4`, total contractual `178.50` (subtotal 150.00, IVA 22.50, tasa municipal 6.00).
3. El catálogo de Booking Central incluye PRUEBA FINAL 2 JUAN, activo, precio 50, nodo `NODE_ALO_KAWSAY_E_FCKP`. Figura en página 3 al consultar con límite 50.
4. La búsqueda de Booking Central responde 200 con 15 resultados y sin página siguiente, pero omite PRUEBA FINAL 2 JUAN; sí devuelve Kawsay Quito Demo. Esto reproduce la omisión, independientemente de la pantalla del navegador.

## Petición a nuestro nodo

Base: `https://kawsay-alo-78f5556.azurewebsites.net/api/v2`

```json
{
  "destino": "Quito",
  "fechaInicio": "2026-11-17",
  "fechaFin": "2026-11-20",
  "adultos": 1,
  "ninos": 0,
  "habitaciones": 1
}
```

## Petición a Booking Central

`POST https://booking-core-api.azurewebsites.net/api/v2/alojamientos/search`

Cabeceras `Content-Type: application/json` y `X-Device-Fingerprint: kawsay-catalog-diagnostic`.

```json
{
  "destino": "Quito",
  "dates": { "checkin": "2026-11-17", "checkout": "2026-11-20" },
  "adultos": 1,
  "ninos": 0,
  "habitaciones": 1
}
```

El equipo de Booking debe revisar la petición de disponibilidad y la razón por la que descarta este ID, incluyendo tipo de habitación `SUITE_DELUXE`, fechas y manejo de errores. No se ha accedido al código ni a los registros privados de Booking; la causa interna precisa sigue sin confirmar. No se alteraron capacidades ni contratos para ocultar la diferencia.

La pantalla compartida pertenece a `rda1-api.onrender.com`; esta comprobación se hizo contra el backend Azure de integración configurado. Verificar también que ese frontend consulte el backend vigente.

Los alojamientos de Guayaquil y Cuenca no corresponden al filtro Quito. Para ellos deben repetirse búsquedas con su ciudad.
