# Direcciones con mapa

El proyecto utiliza React; los equivalentes a los componentes Angular mencionados son `frontend/src/AddressMap.jsx` (selector) y `frontend/src/StayMap.jsx` (ficha pública). Leaflet y react-leaflet ya están en package.json.

En crear/editar alojamiento, escribir dirección y ciudad, pulsar **Buscar dirección en el mapa**, elegir un resultado o marcar manualmente el punto y guardar. El mapa usa `https://tile.openstreetmap.org/{z}/{x}/{y}.png` y atribución © OpenStreetMap contributors.

La búsqueda requiere sesión de administrador. Pasa por el BFF y gateway hacia ms_catalog; no expone claves al navegador. El servidor consulta `https://nominatim.openstreetmap.org/search` únicamente por acción explícita, con identificación de aplicación, búsqueda en Ecuador, cinco resultados como máximo y caché de 24 horas. Un bloqueo transaccional compartido en PostgreSQL limita las peticiones externas a una cada 1,1 segundos entre todas las instancias. No hay autocompletado, búsqueda periódica ni geocodificación masiva. El destino puede cambiarse con `NOMINATIM_SEARCH_URL` en ms_catalog. No introducir información personal o confidencial en la búsqueda.

Política del servicio: https://operations.osmfoundation.org/policies/nominatim/

Las coordenadas validadas se guardan como `coordenadasGps: {latitud, longitud}` en los metadatos del hotel, se devuelven en catálogo/detalle y se muestran en el mapa público. No se asignan coordenadas inventadas a alojamientos anteriores: deben editarse para marcar su ubicación.

Verificación local: compilación, lint y prueba de persistencia/lectura de coordenadas y rechazo de coordenadas inválidas en `test/catalog-amenities.cjs`.
# Selección de punto y dirección — 16 de noviembre de 2026

Publicación: imagen de catálogo `2.3.3-map-address-20261116` en Docker Hub y Azure. La verificación detectó HTTP 404 entre el gateway Express y el FQDN de catálogo con ingreso interno. Se habilitó ingreso HTTPS de catálogo y se mantuvo `/command` protegido por su credencial interna; el health puede ser público. Esto es autenticación de aplicación, no aislamiento estricto de red. Réplicas mínimo cero y máximo una, secretos y datos se conservan. La configuración de despliegue conserva explícitamente esta excepción para no restablecer la ruta que fallaba.

Al seleccionar un resultado se completa Dirección con la calle, numeración y localidad que devuelve el proveedor. Un clic en el mapa o el final del arrastre del marcador conserva las coordenadas exactas elegidas y solicita la dirección cercana mediante geocodificación inversa. No se inventan intersecciones ni números ausentes. Si no hay calle registrada, se informa al usuario y puede escribir o corregir la dirección manualmente.

Se reutiliza el endpoint administrativo protegido `admin/geocode`, que ahora acepta coordenadas numéricas además de búsquedas por texto. No se modifican rutas públicas ni esquemas del contrato Booking. Las peticiones rápidas del mapa se agrupan durante 1,2 segundos; las respuestas antiguas no reemplazan una selección más reciente. El guardado espera mientras se resuelve la dirección. Resultados vacíos y errores no borran silenciosamente el texto existente.

Ambos modos comparten el límite global y la caché del servidor. El proveedor es configurable mediante `NOMINATIM_SEARCH_URL` y `NOMINATIM_REVERSE_URL`. No se realizan consultas al teclear ni cargas masivas. Se mantiene atribución, User-Agent y máximo de una petición por segundo de la aplicación conforme a la [política pública](https://operations.osmfoundation.org/policies/nominatim/). El resultado corresponde al objeto adecuado cercano y debe verificarse antes de guardar, según la [documentación de reverse](https://nominatim.org/release-docs/latest/api/Reverse/).

Pruebas aisladas: `node test/geocoding.cjs` y `test/unit/address-map.test.jsx` cubren búsqueda, calle y número, caché, límite compartido, coordenadas inválidas, ausencia de dirección y respuestas fuera de orden. La verificación en navegador se realiza sin guardar alojamientos.

