-- Se ejecuta en CADA base: definiciones iguales, almacenamiento independiente.
BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE DOMAIN uuid_v4 AS uuid
 CHECK (VALUE::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');
-- Sin typmod para RECHAZAR >2 decimales en lugar de redondear al insertar.
CREATE DOMAIN money_amount AS numeric
 CHECK (VALUE >= 0 AND VALUE <= 999999999.99 AND VALUE = round(VALUE, 2));
CREATE DOMAIN hotel_code AS varchar(64)
 CHECK (VALUE ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$'
 AND VALUE NOT IN ('health','eventos','categorias','tipos','orders','reservations',
                  'reservas','search','availability','promociones'));
CREATE DOMAIN room_type_code AS varchar(40) CHECK (VALUE ~ '^[A-Z0-9_]{2,40}$');
CREATE DOMAIN rate_plan_code AS varchar(30) CHECK (VALUE ~ '^[A-Z0-9_]{2,30}$');
CREATE TABLE schema_manifest (
 version varchar(20) PRIMARY KEY, canonical_version varchar(20) NOT NULL,
 installed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO schema_manifest(version,canonical_version) VALUES ('rda2-design-1','2.2.0');
CREATE TABLE inbox (
 producer varchar(80) NOT NULL, event_id uuid_v4 NOT NULL,
 processed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(producer,event_id)
);
CREATE TABLE outbox (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), aggregate_key varchar(200) NOT NULL,
 aggregate_version bigint NOT NULL CHECK(aggregate_version > 0),
 event_type varchar(100) NOT NULL, correlation_id varchar(64) NOT NULL,
 -- Solo payloads explícitos SIN PII ni claves digitales. Validar allowlist al publicar.
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 occurred_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_attempt_at timestamptz,
 UNIQUE(aggregate_key,aggregate_version,event_type)
);
CREATE INDEX outbox_pending ON outbox(next_attempt_at,occurred_at) WHERE published_at IS NULL;
CREATE TABLE audit_log (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), actor_subject varchar(200) NOT NULL,
 action varchar(100) NOT NULL, resource_id varchar(200) NOT NULL,
 correlation_id varchar(64) NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
