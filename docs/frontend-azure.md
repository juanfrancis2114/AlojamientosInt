# Web original conectada a los microservicios

La web React conserva su inicio de sesion y cuentas existentes. Sus operaciones de alojamientos, cotizacion, reservas, comprobantes, resenas, inventario y recepcion pasan por `/api/v2/web` en el backend de la web, que llama al gateway de Azure `/api/v2`. No se usan las tablas antiguas de reservas para estas operaciones cuando `AZURE_WEB_ENABLED=true`.

Las fichas de huespedes se migraron a `ms_clients.clients` en Supabase. Los microservicios siguen ejecutandose en Azure. Las cuentas de acceso conservan las tablas de identidad existentes de Supabase; son registros distintos. Ver [ubicacion de los datos y respaldo](datos-supabase.md).

El backend valida la sesion y firma una identidad de corta duracion con el rol y correo de la cuenta. El gateway verifica esa firma antes de conceder permisos. Las credenciales de integracion y firma solo existen en variables de servidor; React no recibe la X-API-Key. Un error de Azure se muestra al usuario sin volver a las reservas antiguas.

## Uso

1. Entrar con la cuenta de administrador en la web original y abrir Administracion.
2. Alojamientos muestra el catalogo Azure y permite crear, editar los datos y administrar imagenes. El alta crea habitaciones, tarifa e inventario y encola stock para Booking.
3. Reservas muestra tanto las creadas en la web como las que llegan desde Booking.
4. Recepcion / Check-in permite buscar por codigo local, nombre o correo, abrir el modal y registrar los huespedes presentes. Confirmar solamente cuando el huesped llegue fisicamente.
5. Estado de integracion muestra si la notificacion de llegada fue entregada a Booking o permanece pendiente. Registrar localmente una llegada no implica por si solo que Booking ya la haya confirmado.
6. Disponibilidad muestra las unidades disponibles, reservadas y bloqueadas por noche. Limpieza permite confirmar la preparacion tras la salida.

Booking y el nodo generan codigos propios. Buscar por correo permite localizar la reserva aun cuando el codigo BKG de Booking sea diferente del BK-HOTEL local.

## Limites explicitos

- La modificacion de fechas de una reserva no forma parte del flujo implementado en los microservicios; se ofrecen consulta y cancelacion.
- El total de habitaciones es editable: permite añadir unidades y retirar únicamente unidades libres sin reservas actuales/futuras ni preparación pendiente. Se conservan IDs, reservas e historial y se actualiza el stock por noche. La ocupación de adultos/niños por unidad se conserva. Despublicar/eliminar continúa deshabilitado hasta disponer de un flujo coordinado de baja.
- La consulta de todas las reservas usa paginas de 50, que es el maximo aceptado por los servicios.
- Las pruebas locales usan dobles de Booking/RabbitMQ. La confirmacion de llegada real requiere una prueba conjunta con Booking.

## Verificacion

`npm run build`, `npm run lint`, `node test/azure-web.cjs`, `node test/microservices.cjs`.

`node scripts/verify-web-azure.cjs` comprueba el sitio publicado con Chrome, la reserva de integracion, el modal y el control de sesion. Abre el modal sin confirmar la llegada de un huesped real.

Configuracion privada: `node scripts/deploy-microservices-azure.cjs web-bridge`, luego `node scripts/configure-web-bridge.cjs`. Ambos conservan los secretos fuera del repositorio y de los mensajes.
