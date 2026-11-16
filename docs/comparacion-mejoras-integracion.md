# Comparación con la conversación de Posada EC — 12 de noviembre de 2026

La conversación adjunta describe otro proyecto (Angular, Kong y Azure Container Apps). Se contrastó con Kawsay (React, gateway propio, ocho servicios y Azure App Service). Sus comandos, credenciales, decisiones abandonadas y nombres de tablas no son instrucciones para ejecutar en nuestra infraestructura.

| Mejora descrita | Resultado en Kawsay |
| --- | --- |
| Titular real, documento y datos de estancia en check-in | Implementado: cédula/RUC/pasaporte guardado, alojamiento, fechas, importe canónico y unidad asignada. Documento de solo lectura; ausencia visible y confirmación bloqueada. |
| Verificar documento físico | Obligatorio en el modal; cada apertura inicia sin verificar. La notificación mantiene el cliente real y la clave del nodo. |
| Habitación fijada al reservar | Ya existía en el inventario transaccional. Ahora se muestra su número real, en lugar del fragmento de UUID utilizado por recepción. Una unidad única se identifica por el alojamiento. No se promete una habitación diferente ni se cambia el precio. |
| Cambiar habitación como excepción | No se añadió un cambio arbitrario: exige diseñar una reasignación atómica del libro de noches, con motivo e historial. Las asignaciones existentes se respetan. |
| Filtros de mostrador | Todas, pendientes, hospedados, completadas y canceladas, con contadores. |
| Motivo y autor de cancelación | Visibles en recepción, leídos de los registros reales de cancelación. |
| Check-out con consumos y devolución de acceso | Implementado con productos, cantidades, importes exactos, método de liquidación, observaciones y confirmación de llaves. Validación antes de modificar estado. No procesa un cobro bancario. |
| Unidad en preparación para todos los alojamientos | El modelo ya admite todas las unidades físicas. Ahora el bloqueo operativo permanece hasta completar limpieza e inspección, también para noches futuras. No se descuenta dos veces una habitación con uso nocturno. |
| Salida anticipada libera noches | Implementado: libera desde la fecha local de salida efectiva, conserva las noches anteriores, el importe acordado y el historial. La limpieza impide revender antes de preparar. No calcula un reembolso automático por salida anticipada. |
| Tablero de habitaciones con próxima reserva | Implementado: estado físico, próxima estancia asignada, huésped y última preparación registrada. Una habitación físicamente lista puede tener reservas futuras; ambos datos se presentan separados. |
| Actualización sin recargar | Recepción, unidades, limpieza y notificaciones consultan automáticamente cada 15 segundos mientras la pestaña está visible. Importes cada 30 segundos. Es polling, no WebSocket ni una garantía de actualización instantánea de la interfaz de Booking. Los eventos de stock siguen REST/RabbitMQ. |
| Reintento manual con Booking | Programa los avisos pendientes existentes; respeta sus bloqueos, IDs e idempotencia y no crea una llegada ficticia. El trabajador publica y espera confirmación. |
| Huéspedes adicionales | Se informa del exceso y se consulta otra unidad para las fechas. La reserva adicional requiere el flujo normal y su propio precio; el administrador no reserva como huésped. Se mantiene el límite contratado en la llegada original. No se inventa multa ni se excede aforo. |
| Total distinto entre panel y Booking | Nuestro panel ya utiliza `total` y `desgloseFiscal` de la orden. Se añadió vista mensual con total, IVA+tasa e importe sin impuestos. Es un resumen contractual, no conciliación de cobros. |
| Comisión/neto | No se inventa una comisión inexistente. Se presenta importe sin impuestos. Canceladas excluidas del resumen. |
| Cancelar por UUID/external ID/código | Ya admitía los tres identificadores locales. Se admite buscar `BKG-…` únicamente si se recibió y guardó como referencia de Saga/pago; desconocido da 404 y ambiguo 409. No se deriva un identificador central a partir de un código local. |
| Consumidor final | El flujo integrado ya exige cédula, RUC o pasaporte; no tiene esa opción. |
| Acciones y búsqueda coherentes | Encabezado Acciones existente; ahora acciones agrupadas, controles legibles y táctiles, barra de búsqueda adaptable y estados traducidos. |
| Imágenes, galería y móvil | La galería ya tenía contador, selección y teclado. Se añaden dimensiones de imagen y barra móvil para volver a disponibilidad. |
| Mapa de ubicación | Carga diferida de Leaflet/OpenStreetMap, sin clave, solo con coordenadas presentes. Se advierte que es catálogo de demostración; no se inventa una posición. |
| Catálogos y usuarios | Ya existen gestión de usuarios, destinos y servicios del alojamiento. No se importan los catálogos/tablas `booking.*` de Posada a los esquemas `ms_*`. |
| Borrar/suspender alojamientos | No se habilita un borrado que deje inventario vendible ni se renombran estados internos como si fueran otros. El historial, las reservas y el contrato se conservan. |
| Retención de cupo 15 min | No se copia: nuestro contrato define cotización de 30 minutos sin retener inventario. La compra vuelve a validar y asigna transaccionalmente. |
| Horario 12:00 / rutas v1 | No se copian: entrada 14:00, salida máxima 11:00 America/Guayaquil y comunicación v2, conforme a la instrucción vigente del equipo. |
| Escala cero / nuevos recursos | No se trasladan ajustes de Container Apps a App Service. No se cambia plan, réplicas, bases ni se crea infraestructura adicional por esta comparación. |

## Integración pendiente de especificación externa

La conversación tampoco confirma una URL ni un esquema de notificación de check-out de Booking: allí `CHECKOUT_REST_PATH` quedó pendiente. Kawsay registra check-out y sincroniza stock; no se inventa un callback ni se afirma que Booking confirmó la salida. El callback de llegada v2 existente se conserva.

## Verificación

Pruebas aisladas: 91 comprobaciones del sistema, incluyendo clientes, compras concurrentes, idempotencia, stock por noche, salida anticipada, consumos exactos, devolución de llaves, limpieza y recuperación. Tres pruebas de interfaz cubren documento, bloqueo de confirmación, exceso de huéspedes y payload de salida. Compilación y lint ejecutados. Las pruebas de llegada no registran la llegada real de huéspedes en producción.

Verificación final: las ocho suites unitarias pasan (46 pruebas). Los 25 controles individuales de Azure y la verificación del navegador de la web original pasan, incluyendo modal en móvil, documento registrado, tablero de unidades e importes. Desde Azure Brasil: health 953/70/51 ms, cotización 1278 ms, creación HTTP 201 en 1823 ms, replay y cancelación correctos. Son mediciones puntuales, no una garantía bajo carga.

También se comprobó en Chrome a 390 px la página pública: barra de disponibilidad visible, traslado del foco al botón correcto y contador de galería. Se inspeccionaron capturas de recepción y detalle en móvil. La vista de check-in muestra la unidad de la reserva real sin confirmar su llegada.

Publicado: frontend en `https://booking-prototipo-alojamientos.vercel.app` y cinco imágenes de servicios modificados con etiqueta `2.2.2-operaciones-20261112` en el Azure existente. Sin migración destructiva de tablas.

Durante la verificación final, el endpoint externo `https://booking-core-api.azurewebsites.net/api/v2/inventory/stock` respondió HTTP 503 con una página de indisponibilidad. Quedaron cuatro eventos de la reserva de auditoría (creación/cancelación, dos noches) en la cola durable, con reintento automático; health muestra `DEGRADED/YELLOW` mientras falten confirmaciones. No se marca una entrega como exitosa para ocultar esa dependencia. La compra de auditoría quedó cancelada localmente y se restauró su inventario.

No se certifica cumplimiento WCAG AA completo: se verifican etiquetas, teclado, controles y adaptación visual; faltaría una auditoría formal con lector de pantalla y contraste de todas las pantallas.
