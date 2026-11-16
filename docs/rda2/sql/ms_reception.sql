BEGIN;
CREATE TABLE stays (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid_v4 NOT NULL UNIQUE,
 hotel_id hotel_code NOT NULL, start_date date NOT NULL, end_date date NOT NULL CHECK(end_date>start_date),
 state varchar(20) NOT NULL CHECK(state IN ('EXPECTED','CHECKED_IN','CHECKED_OUT')),
 checkin_enabled_at timestamptz NOT NULL, checked_in_at timestamptz, checked_out_at timestamptz,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(hotel_id,id),
 CHECK(checked_in_at IS NULL OR checked_in_at>=checkin_enabled_at),
 CHECK(checked_out_at IS NULL OR (checked_in_at IS NOT NULL AND checked_out_at>=checked_in_at))
);
CREATE TABLE room_assignments (
 stay_id uuid_v4 REFERENCES stays(id), room_id uuid_v4 NOT NULL,
 hotel_id hotel_code NOT NULL, allocation_id uuid_v4 NOT NULL,
 PRIMARY KEY(stay_id,room_id), FOREIGN KEY(hotel_id,stay_id) REFERENCES stays(hotel_id,id)
 -- Asignación solo tras confirmación de inventario y habitación READY. No FK remota.
);
CREATE TABLE early_checkin_authorizations (
 stay_id uuid_v4 PRIMARY KEY REFERENCES stays(id), authorized boolean NOT NULL,
 enabled_at timestamptz NOT NULL, admin_subject varchar(200) NOT NULL,
 reason varchar(200), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE digital_keys (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), stay_id uuid_v4 NOT NULL REFERENCES stays(id),
 room_id uuid_v4 NOT NULL, secret_ciphertext bytea NOT NULL, key_reference varchar(100) NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
 -- Secreto cifrado con clave externa/KMS, nunca en logs, outbox ni caché.
);
CREATE TABLE minibar_charges (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), stay_id uuid_v4 NOT NULL REFERENCES stays(id),
 item varchar(80) NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100),
 unit_price money_amount NOT NULL, payment_method varchar(30) NOT NULL
);
COMMIT;
