-- DISEÑO PASO 0. Solo para una instalación NUEVA, NO es migración del prototipo.
-- Ejecutar explícitamente con psql como provisionador, conectado inicialmente a postgres:
-- psql "$PROVISIONING_DSN" -X -v ON_ERROR_STOP=1 -f docs/rda2/sql/master.sql
-- CREATE DATABASE no puede ejecutarse dentro de una transacción.
\set ON_ERROR_STOP on
CREATE ROLE ms_catalog_owner NOLOGIN;
CREATE ROLE ms_rooms_owner NOLOGIN;
CREATE ROLE ms_inventory_owner NOLOGIN;
CREATE ROLE ms_orders_owner NOLOGIN;
CREATE ROLE ms_reception_owner NOLOGIN;
CREATE ROLE ms_pricing_owner NOLOGIN;
CREATE ROLE ms_housekeeping_owner NOLOGIN;
CREATE DATABASE alojamientos_catalog OWNER ms_catalog_owner;
CREATE DATABASE alojamientos_rooms OWNER ms_rooms_owner;
CREATE DATABASE alojamientos_inventory OWNER ms_inventory_owner;
CREATE DATABASE alojamientos_orders OWNER ms_orders_owner;
CREATE DATABASE alojamientos_reception OWNER ms_reception_owner;
CREATE DATABASE alojamientos_pricing OWNER ms_pricing_owner;
CREATE DATABASE alojamientos_housekeeping OWNER ms_housekeeping_owner;
REVOKE ALL ON DATABASE alojamientos_catalog FROM PUBLIC;
REVOKE ALL ON DATABASE alojamientos_rooms FROM PUBLIC;
REVOKE ALL ON DATABASE alojamientos_inventory FROM PUBLIC;
REVOKE ALL ON DATABASE alojamientos_orders FROM PUBLIC;
REVOKE ALL ON DATABASE alojamientos_reception FROM PUBLIC;
REVOKE ALL ON DATABASE alojamientos_pricing FROM PUBLIC;
REVOKE ALL ON DATABASE alojamientos_housekeeping FROM PUBLIC;
-- Infraestructura crea LOGINs/contraseñas fuera del repositorio: migrador miembro
-- del owner; runtime NO es owner, recibe CONNECT/USAGE y permisos DML mínimos.
\connect alojamientos_catalog
SET ROLE ms_catalog_owner;
\ir common.sql
\ir ms_catalog.sql
RESET ROLE;
\connect alojamientos_rooms
SET ROLE ms_rooms_owner;
\ir common.sql
\ir ms_rooms.sql
RESET ROLE;
\connect alojamientos_inventory
SET ROLE ms_inventory_owner;
\ir common.sql
\ir ms_inventory.sql
RESET ROLE;
\connect alojamientos_orders
SET ROLE ms_orders_owner;
\ir common.sql
\ir ms_orders.sql
RESET ROLE;
\connect alojamientos_reception
SET ROLE ms_reception_owner;
\ir common.sql
\ir ms_reception.sql
RESET ROLE;
\connect alojamientos_pricing
SET ROLE ms_pricing_owner;
\ir common.sql
\ir ms_pricing.sql
RESET ROLE;
\connect alojamientos_housekeeping
SET ROLE ms_housekeeping_owner;
\ir common.sql
\ir ms_housekeeping.sql
RESET ROLE;
