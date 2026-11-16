# Guia de socios: ejecucion local sin creditos Azure

Adaptacion de GUIA SOCIOS ALOJAMIENTOS AZURE CLOUDAMQP.md. El contrato alojamientos-openapi-v2.yaml 2.2.0 conserva sus rutas y esquemas. Esta alternativa ejecuta los siete microservicios, el gateway y PostgreSQL en Docker Desktop, sin crear App Service, planes B1 ni bases en Azure. Consume los recursos de tu computadora.

Desde booking-prototipo, con Docker Desktop abierto y motor Linux:

```powershell
./scripts/docker-local.ps1 up
./scripts/docker-local.ps1 status
./scripts/docker-local.ps1 verify
```

Health: http://localhost:3000/api/v2/alojamientos/health

API base: http://localhost:3000/api/v2

Para detener conservando las siete bases:

```powershell
./scripts/docker-local.ps1 down
```

No borrar el volumen PostgreSQL. El archivo privado .env.microservices contiene las credenciales y esta excluido de Git y de las imagenes.

## Correspondencia con la guia

| Requisito | Implementacion / evidencia |
|---|---|
| Health, catalogo, busqueda, cotizacion | Gateway REST /api/v2; precio congelado 30 minutos |
| Compra y cancelacion | ms_orders y ms_inventory; idempotencia persistente, Saga y bloqueo de cupo por noche |
| Seguridad | API key y OAuth2 client credentials en gateway; RPC interno autenticado |
| Limpieza, recepcion, tarifas | Microservicios independientes; reglas America/Guayaquil |
| Stock REST/RabbitMQ | Outbox persistente y reintentos en ms_inventory; canales externos desactivados inicialmente |
| Evidencia local | scripts/verify-docker-microservices.cjs y artifacts/docker-microservices-report.json |
| Azure B1 y direccion publica | No realizados en esta modalidad local; requieren una decision de hospedaje adicional |

## Lo que falta para Booking central

Localhost solo es accesible desde esta computadora: el Booking de Azure no puede llamarlo. Sin Tailscale, hace falta una URL HTTPS publica mediante un tunel o un hospedaje acordado. Docker Hub almacena imagenes, no publica la API. No hay URL publica configurada por este procedimiento. La sustitucion de Azure B1 por ejecucion local debe acordarse con el docente si B1 es obligatorio en la entrega.

En .env.microservices, configurar de forma privada BOOKING_API_KEY y RABBITMQ_URL y habilitar STOCK_CHANNELS=rest,rabbitmq solo cuando el nodo este registrado y el equipo central este listo para recibir eventos. Reiniciar con el comando up. Las credenciales de acceso a tu API y la clave para llamar a Booking pueden ser diferentes. No publicar secretos en Git ni Docker Hub.

Despues de activar los canales, cargar nuevamente el inventario mediante la operacion administrativa del contrato para generar snapshots iniciales. Verificar con Booking la recepcion de una actualizacion por cada noche al reservar, cancelar y bloquear. Las pruebas locales no certifican esa entrega externa. No marcar RabbitMQ como conectado ni completar una ficha con URL de Azure hasta comprobarlo realmente.

Si ya existen otros recursos facturables de Azure, ejecutar Docker local no los elimina ni cancela su facturacion. Este procedimiento no modifica recursos de Azure.

El catalogo inicial es demostrativo y no migra los datos de la web publicada. Para arquitectura, imagenes y persistencia consultar microservices/README.md.
