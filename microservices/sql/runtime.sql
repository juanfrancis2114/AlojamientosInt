BEGIN;
-- Solo metadata privada y vistas materializadas del propietario, nunca joins remotos.
CREATE TABLE service_records(id text PRIMARY KEY,kind varchar(60) NOT NULL,payload jsonb NOT NULL);
CREATE INDEX service_records_kind ON service_records(kind);
CREATE TABLE stock_deliveries(
 id uuid_v4 PRIMARY KEY REFERENCES outbox(id),key text NOT NULL,version bigint NOT NULL,
 rest_ack boolean NOT NULL DEFAULT false,amqp_ack boolean NOT NULL DEFAULT false,
 attempts integer NOT NULL DEFAULT 0,next_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(key,version)
);
COMMIT;
