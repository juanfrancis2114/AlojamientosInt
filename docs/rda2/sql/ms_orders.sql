BEGIN;
CREATE FUNCTION valid_cedula(document text) RETURNS boolean
 LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE i integer; digit integer; total integer := 0;
BEGIN
 IF document !~ '^[0-9]{10}$' THEN RETURN false; END IF;
 FOR i IN 1..9 LOOP
  digit := substring(document,i,1)::integer * CASE WHEN i%2=1 THEN 2 ELSE 1 END;
  total := total + CASE WHEN digit>9 THEN digit-9 ELSE digit END;
 END LOOP;
 RETURN (10-total%10)%10=substring(document,10,1)::integer;
END $$;
CREATE TABLE orders (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 external_order_id varchar(28) NOT NULL UNIQUE CHECK(external_order_id ~ '^ORD-HTL-[A-Z0-9]{3,20}$'),
 booking_code varchar(29) NOT NULL UNIQUE CHECK(booking_code ~ '^BK-HOTEL-[A-Z0-9]{3,20}$'),
 customer_subject varchar(200) NOT NULL, client_id varchar(200) NOT NULL,
 saga_id varchar(64), type_code room_type_code NOT NULL, plan_code rate_plan_code NOT NULL,
 hotel_name varchar(150) NOT NULL, room_type_name varchar(100) NOT NULL,
 start_date date NOT NULL, end_date date NOT NULL CHECK(end_date>start_date AND end_date-start_date BETWEEN 1 AND 30),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10),
 adults integer NOT NULL CHECK(adults BETWEEN 1 AND 20), children integer NOT NULL DEFAULT 0 CHECK(children BETWEEN 0 AND 10),
 children_ages jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(children_ages)='array'),
 state varchar(20) NOT NULL CHECK(state IN ('PENDING','CONFIRMED','CHECKED_IN','CHECKED_OUT','CANCELLED')),
 quote_id uuid_v4, allocation_id uuid_v4 UNIQUE,
 subtotal money_amount NOT NULL, vat_percent numeric(5,2) NOT NULL DEFAULT 15 CHECK(vat_percent=15),
 vat_value money_amount NOT NULL, municipal_fee money_amount NOT NULL, discount money_amount NOT NULL DEFAULT 0,
 total money_amount NOT NULL, currency char(3) NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
 payment_method varchar(30) CHECK(payment_method IN ('TARJETA_CREDITO','TARJETA_DEBITO','TRANSFERENCIA','SIMULADO','PAGO_EN_SITIO')),
 payment_reference varchar(64), regime varchar(30) NOT NULL, payment_model varchar(30) NOT NULL,
 package_snapshot jsonb, cancellation_snapshot jsonb NOT NULL,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(vat_value=round(subtotal*vat_percent/100,2)),
 CHECK(municipal_fee=2.00*(end_date-start_date)*quantity),
 CHECK(total=subtotal+vat_value+municipal_fee-discount), UNIQUE(hotel_id,id)
);
CREATE INDEX orders_saga ON orders(client_id,saga_id) WHERE saga_id IS NOT NULL;
CREATE TABLE order_guests (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid_v4 NOT NULL REFERENCES orders(id),
 is_primary boolean NOT NULL, full_name varchar(120) NOT NULL CHECK(full_name ~ '^\S+(\s+\S+)+$'),
 document_type varchar(10) NOT NULL CHECK(document_type IN ('CEDULA','RUC','PASAPORTE')),
 document_value varchar(13) NOT NULL, email varchar(120), phone varchar(30), nationality varchar(60),
 CHECK((document_type='CEDULA' AND valid_cedula(document_value))
 OR (document_type='RUC' AND document_value ~ '^[0-9]{13}$')
 OR (document_type='PASAPORTE' AND document_value ~ '^[A-Z0-9]{6,12}$'))
 -- PII: acceso restringido, backups cifrados y política de retención. No sale en eventos.
);
CREATE UNIQUE INDEX primary_guest ON order_guests(order_id) WHERE is_primary;
CREATE TABLE order_nights (
 order_id uuid_v4 REFERENCES orders(id), night date NOT NULL, price money_amount NOT NULL,
 PRIMARY KEY(order_id,night)
 -- precio de TODAS las habitaciones esa noche. Suma exacta validada por ms_orders.
);
CREATE TABLE order_transitions (
 order_id uuid_v4 REFERENCES orders(id), version bigint NOT NULL CHECK(version>0),
 state varchar(20) NOT NULL CHECK(state IN ('PENDING','CONFIRMED','CHECKED_IN','CHECKED_OUT','CANCELLED')),
 occurred_at timestamptz NOT NULL DEFAULT now(), correlation_id varchar(64) NOT NULL,
 PRIMARY KEY(order_id,version)
);
CREATE TABLE idempotency_requests (
 client_id varchar(200) NOT NULL, key uuid_v4 NOT NULL,
 operation varchar(30) NOT NULL CHECK(operation IN ('CREATE_ORDER','CANCEL_ORDER')),
 target varchar(200) NOT NULL, request_hash char(64) NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 state varchar(20) NOT NULL CHECK(state IN ('IN_PROGRESS','COMPLETED')),
 order_id uuid_v4 REFERENCES orders(id), response_status integer CHECK(response_status BETWEEN 200 AND 599),
 response_body jsonb, response_headers jsonb,
 first_seen_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 PRIMARY KEY(client_id,key), CHECK(expires_at>=first_seen_at+interval '24 hours'),
 CHECK(state<>'COMPLETED' OR (response_status IS NOT NULL AND response_body IS NOT NULL))
 -- No borrar IN_PROGRESS ni decisiones sin resolver. La respuesta puede contener PII.
);
CREATE TABLE inventory_decisions (
 operation_id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid_v4 NOT NULL REFERENCES orders(id),
 action varchar(10) NOT NULL CHECK(action IN ('CREATE','CANCEL')),
 decision varchar(20) NOT NULL CHECK(decision IN ('UNDECIDED','COMMIT','ABORT')),
 allocation_id uuid_v4, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 inventory_ack_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(order_id,action)
);
CREATE TABLE cancellations (
 order_id uuid_v4 PRIMARY KEY REFERENCES orders(id), requested_by varchar(30) NOT NULL,
 reason varchar(300), refund money_amount NOT NULL, cancelled_at timestamptz NOT NULL DEFAULT now()
);
-- Feed público global del nodo. NO usar SERIAL/SEQUENCE: rollback dejaría huecos.
CREATE TABLE feed_counter (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), last_value bigint NOT NULL CHECK(last_value>=0));
INSERT INTO feed_counter VALUES(true,0);
CREATE TABLE event_feed (
 sequence bigint PRIMARY KEY CHECK(sequence>0), event_id uuid_v4 NOT NULL UNIQUE,
 source_service varchar(80) NOT NULL, type varchar(100) NOT NULL CHECK(type IN (
 'alojamiento.reserva.confirmada','alojamiento.reserva.cancelada','alojamiento.checkin.completado',
 'alojamiento.checkout.completado','alojamiento.stock.actualizado')),
 subject varchar(200) NOT NULL, correlation_id varchar(64) NOT NULL,
 occurred_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(jsonb_typeof(data)='object')
 -- Publicar: dedup event_id, bloquear feed_counter, incrementar e insertar en UNA transacción.
);
COMMIT;
