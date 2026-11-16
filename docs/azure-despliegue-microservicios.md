# Despliegue de integracion Kawsay en Azure

Nodo: `NODE_ALO_KAWSAY`. Tienda: Kawsay Estancias. Contrato canónico 2.2.0 sin cambios de rutas ni esquemas.

- API REST: https://kawsay-alo-78f5556.azurewebsites.net/api/v2
- Health: https://kawsay-alo-78f5556.azurewebsites.net/api/v2/alojamientos/health
- OpenAPI: https://kawsay-alo-78f5556.azurewebsites.net/api/v2/openapi.json

La ficha con la clave esta en `artifacts/azure-microservices/FICHA-INTEGRACION-PRIVADA.txt`, excluida de Git. Completar integrantes y correo antes de enviarla al docente. No copiar su clave a este documento publico.

## Infraestructura real

Region `brazilsouth`, suscripcion Azure for Students, grupo `rg-kawsay-estancias-alo`.

- Ocho App Service Linux con imagenes Docker privadas: siete microservicios y gateway. HTTPS, Always On, puerto8080 y arranque extendido600s.
- Un solo plan compartido `plan-kawsay-estancias-alo`, **B2**. La guia solicitaba B1: se probo B1 y permanecio al100% de CPU con fallos de arranque/health. Se amplio a B2 para ejecutar los ocho contenedores. Esta es una diferencia de capacidad respecto de la guia, no un cambio del contrato.
- Registro privado Basic `kawsayalo78f5556`, ocho imagenes de aplicacion con tag2.2.0.
- PostgreSQL16 Flexible Server `kawsay-alo-pg-78f5556`, Burstable Standard_B1ms,32GiB: siete bases, propietarios y logins separados; TLS con verificacion de certificado. La regla de IP del migrador se elimina al terminar. El firewall permite servicios Azure; no se expone acceso universal por IP.
- Los microservicios reciben su propia conexion SQL. Solo gateway recibe las claves de firma OAuth y la API key publica; los comandos internos exigen credencial m2m. Recepcion posee clave de cifrado independiente.
- Zona de negocio America/Guayaquil. El portal y los historicos anteriores de Vercel permanecen separados; este despliegue tiene catalogo demostrativo HTL-KAWSAY-001, dos habitaciones y tarifa propia para integrar.

Este alojamiento consume credito: plan B2, PostgreSQL y registro tienen costes independientes. Docker no los elimina. Parar solamente las Web Apps no cancela la facturacion del plan. No se crearon ocho planes de App Service.

## Verificacion observada en Azure

Auditoria por HTTPS desde fuera de Azure:

- Los siete servicios respondieron200 UP y el gateway200 HEALTHY/GREEN.
- Tres mediciones de health con conexion caliente:770,286 y493ms.
- Catalogo, busqueda y cotizacion validados contra los esquemas canonicos.
- Reserva201 en1071ms; replay con la misma clave devolvio la misma respuesta y cabecera Idempotent-Replayed.
- Compensacion Saga100%, replay identico y recuperacion del cupo.
- Prueba adicional agotando dos habitaciones:409 OUT_OF_STOCK. Repetir cancelacion con nueva clave devolvio yaCancelada:true. Se liberaron las habitaciones de prueba.
- Tras la primera reserva/cancelacion de dos noches, status del outbox: canales rest,rabbitmq; pending0; failed0. El worker exige ACK HTTP y publisher confirms AMQP. No demuestra por si solo que el Orquestador ya registro el nodo ni completa una compra E2E iniciada desde la interfaz de Booking.

Las mediciones son evidencia de estas pruebas, no una garantia de latencia futura. Registros privados: `artifacts/azure-microservices/health.json`, `capacity-audit.json` y configuracion del despliegue. No publicar archivos privados de esta carpeta.

## Reejecucion controlada

`scripts/deploy-microservices-azure.cjs` usa la sesion Azure local y guarda secretos en artifacts excluido. Fases disponibles: resources, images, database, apps, integration, restart, audit, stock-status y handoff. No ejecutar resources o apps a ciegas sobre produccion: apps aplica configuracion inicial; integration activa REST/RabbitMQ. Cada fase requiere acceso a Azure y puede modificar recursos facturables.

Para auditar el nodo existente:

```powershell
node scripts/deploy-microservices-azure.cjs audit --mutations
node scripts/verify-azure-capacity.cjs
node scripts/deploy-microservices-azure.cjs stock-status
```

Las pruebas crean reservas de auditoria y las cancelan al finalizar. Coordinar su uso cuando otros equipos esten usando las mismas habitaciones de demostracion.

Pendiente externo: enviar ficha privada al docente, completar identidad del equipo y ejecutar con Booking una compra/cancelacion iniciada en su Orquestador. No se enviaron mensajes al docente automaticamente.
