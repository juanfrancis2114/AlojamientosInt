# Alta web de alojamientos integrados — 10 de noviembre de 2026

Pagina publicada: https://kawsay-alo-78f5556.azurewebsites.net/administracion

Entrar con la clave privada de la ficha de integracion, abrir Crear alojamiento y completar nombre, ciudad, direccion, tarifa exacta, habitaciones fisicas, capacidad y fechas iniciales de stock. Precio base por habitacion/noche: se agrega IVA15% y USD2 por habitacion/noche. El formulario inicial configura hotel, SUITE_DELUXE y plan flexible con desayuno. El periodo inicial a sincronizar es de1 a30 noches; no define una fecha de cierre permanente del hotel.

Publicar crea un borrador en ms_catalog, prepara habitaciones en ms_rooms, tarifa en ms_pricing e inventario nocturno en ms_inventory. Solo entonces activa el catalogo y carga los snapshots al outbox REST/RabbitMQ. No cambia el contrato publico canonico de lectura, cotizacion o reserva. La operacion administrativa nueva es POST /api/v2/alojamientos/admin/propiedades con Idempotency-Key UUIDv4 y scope alojamientos:admin. Repetir los mismos datos y clave devuelve el mismo alojamiento; claves con datos distintos se rechazan. Una preparacion fallida queda recuperable al reintentar.

El precio, descripcion y fotos del catalogo se devuelven desde los datos ingresados. Se admite el filtro GET /alojamientos?ciudad=Cuenca. El alta no escribe en Supabase: cada servicio usa su PostgreSQL de Azure. No se crearon nuevos planes ni bases para esta ampliacion.

## Prueba con Booking

1. Crear aqui el alojamiento con stock para las fechas de la prueba.
2. La persona responsable de Booking debe sincronizar/consultar el catalogo de NODE_ALO_KAWSAY. Los eventos de stock actualizan cupo; no sustituyen necesariamente la importacion de nombre, ciudad y tarifa por Booking.
3. Buscar en Booking la misma ciudad, fechas y capacidad. Reservar.
4. Aqui pulsar Actualizar catalogo y disponibilidad y consultar esas mismas fechas: el cupo debe bajar por cada noche reservada. Cancelar desde Booking debe restaurarlo.

No se necesita dar acceso al Portal de Azure a Booking ni compartir contrasenas de bases.

## Alojamiento de demostracion creado desde Chrome

- Nombre: Kawsay Prueba Booking E61AE2.
- ID: HTL-KAWSAY-F3F134CF3913788C.
- Ciudad: Cuenca.
- Llegada:2026-11-14; salida:2026-11-16; noches14 y15.
- Dos habitaciones, capacidad2adultos por habitacion.
- Tarifa base:USD75.50 por habitacion/noche.
- Consulta publica: https://kawsay-alo-78f5556.azurewebsites.net/api/v2/alojamientos/HTL-KAWSAY-F3F134CF3913788C

Se comprobo con navegador real el alta201, lectura de catalogo, cotizacion, reserva201 y descuento visible de2 a1 en las dos noches. Se cancelo esa reserva al terminar para conservar el cupo de demostracion. El alojamiento se conserva para probar con la integradora. No se comprobo su visibilidad en la interfaz de Booking Central, a la que no se accedio.

Evidencia privada: artifacts/azure-microservices/property-browser-audit.json y alta-alojamiento-descuento.png. Suite aislada ampliada:78 comprobaciones aprobadas, incluyendo recuperacion ante caida de tarifas, idempotencia del alta, hotel incompleto oculto, reserva del nuevo hotel y restauracion del cupo.

## Base de datos en el Portal de Azure

Mostrar todos los recursos → kawsay-alo-pg-78f5556. Bases: alojamientos_catalog (hotels), alojamientos_rooms (room_types/rooms), alojamientos_pricing (rate_plans), alojamientos_inventory (stock_nights), alojamientos_orders (orders), alojamientos_reception (stays), alojamientos_housekeeping y alojamientos_clients (clients). Para explorar filas usar pgAdmin/DBeaver con conexion TLS y credenciales privadas; abrir el recurso no es el formulario de alta comercial.
