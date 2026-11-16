# Migración a Docker Hub y Azure Container Apps

## Estado preparado

Se construyeron nueve imágenes Linux locales con etiqueta `2.3.0-scalezero-20261113`: ocho servicios de dominio y gateway. El repositorio elegido es **privado**, `juanfrancis2114/kawsay-alojamientos`, usando etiquetas `<servicio>-2.3.0-scalezero-20261113`. La sesión de Docker Desktop se autorizó. El token estable se lee de `.env` mediante `DOCKERHUB_TOKEN`; no debe publicarse.

Actualización: nueve imágenes `2.3.1-booking-base-20261113` publicadas en privado y verificadas con push/pull. Los nueve Container Apps están desplegados en el entorno `kawsay-alo-78f5556-consumption`, dominio `ambitioussmoke-4b9800fe.brazilsouth.azurecontainerapps.io`. Salud, catálogo, habitaciones y ambos canales de precios se verificaron en el gateway nuevo. La retirada de App Service/ACR anteriores requiere cambiar primero el endpoint registrado en Booking; esos recursos conservados siguen teniendo coste.

## Configuración destino

- Azure Container Apps, perfil Consumption, región Brasil Sur.
- Por cada servicio: `minReplicas: 0`, `maxReplicas: 1`, una revisión activa, regla HTTP, 0.25 vCPU y 0.5 GiB de memoria.
- Gateway con ingreso público HTTPS; servicios de dominio con ingreso interno.
- Se solicitó ingreso interno para los servicios de dominio. En el entorno Express se observó que `/health` responde también desde Internet; no debe interpretarse esa opción de ARM como aislamiento de red verificado. Los comandos de catálogo y órdenes se comprobaron sin credencial y respondieron 401; las operaciones requieren la clave interna. Si se exige aislamiento de red estricto, hace falta un entorno compatible y otra validación de conectividad.
- Secrets de Container Apps para configuración y credenciales de descarga privada.
- Se conservan las conexiones actuales a Supabase y los datos; no se vuelve a sembrar el catálogo.
- Comunicación interna por FQDNs devueltos por Azure y HTTPS, con la clave interna existente. El entorno Express no utiliza el sufijo `.internal` habitual de otros entornos.
- Tiempo de espera interno configurable mediante `RPC_TIMEOUT_MS` para permitir despertar servicios. Un arranque frío puede superar los tres segundos del contrato: no certificar ese límite con mínimo cero sin medir y acordar el comportamiento.
- El entorno Express no admite Container Apps Jobs. Se configuró un workflow Logic Apps Consumption cada 15 minutos para despertar el gateway y sus dependencias y permitir procesar los reintentos durables. Las credenciales y los datos de ejecución están protegidos. No depende de que un temporizador siga ejecutándose dentro de una réplica apagada. Estas ejecuciones también consumen recursos; no se promete coste cero.

## Secuencia

1. Confirmar repositorio **privado** y token Read & Write. `node scripts/dockerhub-migration.cjs` valida privacidad y ejecuta `docker push` y `docker pull` de cada etiqueta. Si la API web está bloqueada y el usuario ya confirmó manualmente la creación privada, puede ejecutarse con `--repository-confirmed`.
2. `node scripts/deploy-microservices-azure.cjs containerapps-environment` prepara el entorno, sin cambiar el tráfico actual.
3. `node scripts/deploy-microservices-azure.cjs containerapps-deploy` copia la configuración activa y crea los nueve servicios nuevos.
4. `node scripts/deploy-microservices-azure.cjs containerapps-connect` usa los FQDNs reales, seguido de `containerapps-recovery`, que programa los reintentos mediante Jobs o el fallback a Logic Apps.
5. `node scripts/deploy-microservices-azure.cjs containerapps-status` permite comprobar imágenes, ingreso y escala. Verificar salud, autenticación, lectura y flujos de negocio antes de cambiar URLs.
6. `node scripts/configure-web-bridge.cjs --containerapps` verifica la existencia del informe de auditoría y configura el destino del frontend. Publicar de nuevo en Vercel y coordinar con Booking el nuevo endpoint público. Conservar las claves registradas.
7. Solo después de comprobar la integración, retirar recursos anteriores con autorización explícita. Detener una web de App Service no elimina el cobro del plan; conservar B2 y ACR mantiene sus costes. Tampoco se promete consumo cero por usar Docker Hub o mínimo cero.

## Validación local

`node test/containerapps.cjs` verifica las nueve definiciones con mínimo cero/máximo uno, secretos, ingreso interno, conservación de conexiones a bases, job de recuperación y conservación del despliegue anterior. Es una prueba de configuración; no demuestra que Azure haya desplegado correctamente.

Referencias: https://learn.microsoft.com/azure/container-apps/scale-app y https://docs.docker.com/docker-hub/repos/create/.
