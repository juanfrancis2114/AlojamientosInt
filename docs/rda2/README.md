# Entrega Paso 0 — Integración canónica RDA2

Leer [arquitectura-unificada.md](arquitectura-unificada.md): análisis de los adjuntos, siete servicios, autoridad de datos, saga interna de compra, gRPC por noche y reglas de dominio. La [matriz de operaciones](operaciones-canonicas.md) asigna las 36 operaciones del YAML, incluidos aliases.

Los originales están en [contracts/canonical/rda2-v2.2.0](../../contracts/canonical/rda2-v2.2.0/), con SHA-256 en manifest.json. Son entradas de diseño; la aplicación publicada conserva su contrato actual hasta una migración acordada.

## SQL entregado

| Archivo | Uso |
|---|---|
| [master.sql](sql/master.sql) | Provisionamiento explícito de siete bases nuevas y siete owners NOLOGIN con psql |
| [common.sql](sql/common.sql) | Dominios comunes, manifiesto, inbox/outbox y auditoría; se instala en cada base |
| [ms_catalog.sql](sql/ms_catalog.sql) | Propiedades, amenities, medios y reseñas |
| [ms_rooms.sql](sql/ms_rooms.sql) | Tipos y habitaciones físicas |
| [ms_inventory.sql](sql/ms_inventory.sql) | Libro habitación/noche, stock, allocation, bloqueos y entregas gRPC |
| [ms_orders.sql](sql/ms_orders.sql) | Reservas, documentos, idempotencia, decisiones durables y feed |
| [ms_reception.sql](sql/ms_reception.sql) | Estancias, asignación, early check-in, claves y consumos |
| [ms_pricing.sql](sql/ms_pricing.sql) | Planes, restricciones, cotizaciones y promociones |
| [ms_housekeeping.sql](sql/ms_housekeeping.sql) | Preparación, desinfección e inspección |

El maestro es para entorno nuevo, requiere permisos de provisionador y NO debe apuntarse a la base actual del prototipo. Credenciales/LOGINs de runtime se provisionan aparte, sin incluir secretos en SQL. El runtime no hereda ownership; permisos por servicio y base. Sin cambios ni borrados de información actual.

## Validación realizada

Desde la raíz de booking-prototipo:

```text
node scripts/verify-rda2-design.cjs
```

Resultado: **171 comprobaciones**, siete modelos ejecutados por separado en PostgreSQL aislado con PGlite y cobertura de las **36 operaciones** del YAML. Se comprueban huellas, UUID v4, Money exacto, claves locales, cupo de última habitación, rollback de consumo excedente, liberación, módulo10, idempotencia, retención, contador transaccional y desinfección previa a completar limpieza.

Límites: no es prueba de carga ni de concurrencia distribuida; no levanta siete servidores ni verifica el provisionamiento multi-base de psql, los roles en un clúster real, TLS, el puerto remoto50051 o una Saga con Booking. Esos son criterios de implementación y despliegue posteriores. No se generaron controladores, clientes gRPC ni modificaciones a la aplicación en este paso.
