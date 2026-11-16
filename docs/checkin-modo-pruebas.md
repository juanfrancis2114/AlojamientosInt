# Check-in fuera de horario para pruebas

Activado a petición del usuario el 13 de noviembre de 2026 con `RECEPTION_TEST_MODE=true` en recepción de Container Apps y App Service anterior.

Solo la llegada presencial autenticada con rol ADMIN o RECEPCION omite fecha de entrada, hora habilitada y fecha de salida. El check-in del huésped y el rol SERVICE conservan el horario habitual. Se mantienen documento del titular, límites de huéspedes, estado CONFIRMED, inventario asignado y habitación preparada/libre. No se alteraron reservas existentes para probar la publicación.

Confirmar una llegada cambia el estado real y genera la notificación durable a Booking. Para restaurar horarios, establecer `RECEPTION_TEST_MODE=false` en ambos servicios y `receptionTestMode=false` en la configuración privada de despliegue. La imagen de recepción es `2.3.2-reception-test-20261113`; réplicas conservadas en mínimo 0 y máximo 1.

Validación: `node test/reception-time.cjs` cubre fechas futuras/pasadas, modo apagado y roles no permitidos; `node test/microservices.cjs` mantiene sus 112 comprobaciones aprobadas.
