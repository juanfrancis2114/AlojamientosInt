# Clientes y check-in presencial: actualizacion de Booking, 9 de noviembre de 2026

Implementacion publicada sobre el nodo Azure existente. Se agrega `ms_clients` con base exclusiva `alojamientos_clients`: ocho servicios de dominio mas gateway, en el mismo plan B2. No se migra ni reemplaza la base del portal anterior de Vercel. Los huespedes son fichas de clientes; no se les crea una cuenta administrativa ni una contrasena.

## API de clientes

Base: `https://kawsay-alo-78f5556.azurewebsites.net/api/v2`.

Ambas operaciones exigen la API key registrada (`X-API-Key`) u OAuth con `alojamientos:read` para consulta y `alojamientos:book` para alta.

- `GET /clientes?email=...&identificacion=...`:200 con `client_id`, nombre, email, identificacion y telefono.404 si no existe.
- `POST /clientes`, body `{nombre,email,identificacion,telefono}`:201 `{client_id}` para una nueva ficha;200 con el mismo ID si ya existe. No se inventan IDs de otro sistema.
- Correo normalizado a minusculas, documento normalizado a mayusculas. Ambos campos tienen restricciones UNIQUE en PostgreSQL. Altas concurrentes conservan una sola ficha. Identificadores contradictorios devuelven409 CONFLICT, sin fusionar personas automaticamente.
- Nombre sin numeros y longitud maxima120; correo hasta254, documento validado con las reglas del nodo, telefono entre7 y25 caracteres.

Booking debe consultar y, ante404, crear y guardar el `client_id` devuelto. Al comprar, puede incluirlo en `POST /alojamientos/orders/create`. El gateway acepta ese campo adicional y ms_orders comprueba que pertenezca al titular. Si no viene, ms_clients busca/crea por identidad y devuelve el ID real. La orden guarda `guest_client_id` como referencia logica. El `clientId` tecnico usado para OAuth/idempotencia permanece separado de la ficha de la persona.

El contrato canonico original2.2.0 conserva sus rutas, estados y esquemas. Esta ampliacion responde al requerimiento adicional de Booking del9/11; el prefijo de la API sigue siendo v2. No se degrada el contrato a otra version menor.

## Recepcion web en Azure

Panel: `https://kawsay-alo-78f5556.azurewebsites.net/recepcion`.

Entrar con la clave privada de administracion/integracion de la ficha. Se mantiene solo en memoria y se borra al salir; no se incluye en HTML ni localStorage. Solo se muestran reservas integradas de los microservicios Azure. Verificar presencialmente al titular antes de confirmar.

API administrativa:

- `GET /alojamientos/admin/recepcion/reservas`.
- `POST /alojamientos/admin/recepcion/{external_order_id}/checkin`, body `{huespedes_reales,observaciones?}`. Opcionalmente `titularIdentificacion` para contrastar el documento. Exige `alojamientos:admin` y rol de servicio/administracion/recepcion.
- `GET /alojamientos/admin/recepcion/notificaciones?order_id=<UUID local>`: estado, intentos y ultimo codigo HTTP, sin exponer el payload del callback.

Se conservan check-in desde14:00 America/Guayaquil (salvo autorizacion explicita de early check-in), validacion de estancia, habitacion asignada y housekeeping READY. Digital check-in y llegada presencial son operaciones distintas: el callback exige confirmacion presencial explicita. El estado local canonico es CHECKED_IN; la notificacion a Booking usa CONFIRMADO_ASISTIDO.

## Callback durable a Booking

Destino configurado exclusivamente en v2:

`POST https://booking-core-api.azurewebsites.net/api/v2/reservas/{external_order_id}/checkin`

`BOOKING_CHECKIN_URL_TEMPLATE` es una variable privada del servicio de recepcion. `BOOKING_CHECKIN_API_KEY` contiene la clave registrada de esta tienda; no se toma una clave del formulario ni se prueba con claves de otros nodos. No hay fallback a v1. El stock REST tambien usa `/api/v2/inventory/stock`; RabbitMQ conserva su exchange/routing.

Body enviado: `external_order_id`, `client_id` real, `estado: CONFIRMADO_ASISTIDO`, `huespedes_reales`, `admin_id` derivado del actor autenticado, `fecha_checkin` ISO8601 y `observaciones`.

Una fila por orden en reception_notifications queda guardada junto a la materializacion local del check-in. Worker con lease, reintentos y una misma Idempotency-Key UUID por evento. Espera la transicion local, o la recupera si el proceso se interrumpio entre persistir recepcion y transicionar Orders. No publica PII de huespedes en el bus de stock ni envia claves digitales.

Solo200 y un ACK no negativo confirman entrega. Si el ACK identifica otra vertical, otro cliente u otra orden, permanece PENDING con error explicito. Timeout,401 y404 se conservan para reintentar; no se marca DELIVERED ante esos errores. El panel distingue llegada local registrada de confirmacion remota pendiente.

## Evidencia y limite externo

-64 comprobaciones de procesos/bases locales: deduplicacion concurrente, reserva vinculada al ID real, scopes, check-in, reintento tras401, callback con payload correcto, cancelacion, stock y housekeeping. Se cerraron los procesos auxiliares de esa prueba despues de completar las comprobaciones.
- Prueba adicional con PostgreSQL WASM y receptor HTTP:401 deja PENDING,200 de ATRACCIONES se rechaza,200 de ALOJAMIENTOS confirma; tres intentos mantienen clave, URL v2, payload e Idempotency-Key.
-15 comprobaciones en Azure: clientes404/201/200, claves incorrectas401, identidad contradictoria409, compra con client_id real, replay, compensacion y panel publicado. Reporte privado: artifacts/azure-microservices/clients-audit.json.

**Hallazgo en Booking Central:** una prueba negativa con clave invalida, body vacio e ID inexistente recibio200 JSON `acknowledged:true`, `status:CONFIRMADO_ASISTIDO`, `vertical:ATRACCIONES`. No es evidencia de autenticacion correcta ni de check-in de una reserva real de Alojamientos. Booking debe revisar autenticacion, resolucion del nodo y reserva y devolucion de la vertical correcta. El script de esa prueba queda deshabilitado por defecto para evitar repetir efectos inesperados; coordinar cualquier repeticion con Booking.

No se modifico Booking Central. La comprobacion E2E definitiva requiere una reserva creada por su Orquestador y el ACK correspondiente a ese nodo y esa orden, con rechazo401 de claves de otros nodos. No afirmar que ese escenario externo ya paso.
