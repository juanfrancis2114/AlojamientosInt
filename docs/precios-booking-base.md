# Tarifa base enviada a Booking

Cambio solicitado por el usuario el 13 de noviembre de 2026: el nodo transmite a Booking la tarifa base, sin añadir IVA ni tasa municipal. Para PRUEBA FINAL 2 JUAN, USD50 por noche × 3 noches × 1 habitación = **USD150**.

La variable `BOOKING_TAX_COLLECTION=central` en ms_pricing activa la excepción para el canal Booking. Búsqueda, disponibilidad y creación de reserva comparten el mismo cálculo: IVA y tasa municipal del nodo son `0.00`, sin modificar el precio ingresado ni añadir un suplemento al precio por noche. No se alteraron rutas ni esquemas OpenAPI, pero esto es una excepción explícita a la regla de cálculo fiscal del contrato original. No certifica qué cargos adicionales aplique el sistema central de Booking.

La web Kawsay se identifica desde su BFF mediante una firma HMAC server-only y conserva su política original. El usuario no puede elegir el canal fiscal mediante campos de la petición. Las cotizaciones congeladas conservan sus importes acordados; hay que repetir la búsqueda para obtener una nueva cotización neta. Se rechaza reutilizar una cotización entre canales distintos.

Se añadió `tax_collection` en quotes y orders, con política HOTEL por defecto para datos históricos y BOOKING para nuevas operaciones netas. Las restricciones de PostgreSQL siguen comprobando los importes y la fórmula total según esa política. La migración conservó 2852 cotizaciones y 79 reservas, sin modificar sus sumas históricas. Las nuevas órdenes guardan también el porcentaje efectivo y los reembolsos parten del total acordado.

Validación: `node test/pricing-channel.cjs`, 112 comprobaciones de `test/microservices.cjs`, compilación y lint. `node scripts/verify-booking-base.cjs` confirmó en Azure Booking=150.00 y web=178.50 para tres noches con tarifa base 50.00. La comprobación no creó reservas.

La copia de las nuevas imágenes para App Service usa `2.3.1-booking-base-20261113`. Las mismas versiones se publicaron en el repositorio privado de Docker Hub para la migración a Container Apps.
