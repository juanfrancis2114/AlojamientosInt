BEGIN;
CREATE TABLE room_projection (
 hotel_id hotel_code NOT NULL, room_id uuid_v4 NOT NULL, type_code room_type_code NOT NULL,
 source_version bigint NOT NULL CHECK(source_version>0), active boolean NOT NULL,
 PRIMARY KEY(hotel_id,room_id), UNIQUE(hotel_id,room_id,type_code)
);
CREATE TABLE stock_nights (
 hotel_id hotel_code NOT NULL, type_code room_type_code NOT NULL, night date NOT NULL,
 total_units integer NOT NULL CHECK(total_units>=0), version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 last_emitted_epoch_ms bigint NOT NULL DEFAULT 0 CHECK(last_emitted_epoch_ms>=0),
 PRIMARY KEY(hotel_id,type_code,night)
 -- Esta fila se bloquea FOR UPDATE antes de modificar el libro room_night_usage.
);
CREATE TABLE allocations (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 order_id uuid_v4 NOT NULL UNIQUE, operation_id uuid_v4 NOT NULL UNIQUE,
 state varchar(20) NOT NULL CHECK(state IN ('HELD','COMMITTED','RELEASED')),
 start_date date NOT NULL, end_date date NOT NULL CHECK(end_date>start_date AND end_date-start_date<=30),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10),
 -- Un hold interno de compra no es una cotización; no caduca por reloj sin consultar decisión.
 reconcile_after timestamptz NOT NULL, decision_version bigint NOT NULL DEFAULT 0 CHECK(decision_version>=0),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(hotel_id,id)
);
CREATE TABLE room_blocks (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 room_id uuid_v4 NOT NULL, reason varchar(20) NOT NULL CHECK(reason IN ('HOUSEKEEPING','MAINTENANCE','MANUAL')),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 state varchar(20) NOT NULL CHECK(state IN ('ACTIVE','RELEASED')), source_event_id uuid_v4 NOT NULL UNIQUE,
 UNIQUE(hotel_id,id), FOREIGN KEY(hotel_id,room_id) REFERENCES room_projection(hotel_id,room_id)
);
CREATE TABLE room_night_usage (
 hotel_id hotel_code NOT NULL, room_id uuid_v4 NOT NULL, type_code room_type_code NOT NULL, night date NOT NULL,
 allocation_id uuid_v4, block_id uuid_v4,
 PRIMARY KEY(hotel_id,room_id,night),
 CHECK ((allocation_id IS NOT NULL)::integer + (block_id IS NOT NULL)::integer = 1),
 FOREIGN KEY(hotel_id,room_id,type_code) REFERENCES room_projection(hotel_id,room_id,type_code),
 FOREIGN KEY(hotel_id,type_code,night) REFERENCES stock_nights(hotel_id,type_code,night),
 FOREIGN KEY(hotel_id,allocation_id) REFERENCES allocations(hotel_id,id),
 FOREIGN KEY(hotel_id,block_id) REFERENCES room_blocks(hotel_id,id)
 -- Solo consumos activos. Al liberar, borrar la fila y conservar historial en allocation/block/outbox.
);
CREATE INDEX usage_by_night ON room_night_usage(hotel_id,type_code,night);
CREATE FUNCTION enforce_nightly_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h hotel_code; t room_type_code; d date; capacity integer; used integer;
BEGIN
 -- Claves de inventario inmutables por operación: mover = DELETE + INSERT.
 IF TG_OP='DELETE' THEN h:=OLD.hotel_id; t:=OLD.type_code; d:=OLD.night;
 ELSE h:=NEW.hotel_id; t:=NEW.type_code; d:=NEW.night; END IF;
 SELECT total_units INTO capacity FROM stock_nights
  WHERE hotel_id=h AND type_code=t AND night=d FOR UPDATE;
 SELECT count(*) INTO used FROM room_night_usage WHERE hotel_id=h AND type_code=t AND night=d;
 IF used>capacity THEN RAISE EXCEPTION 'nightly capacity exceeded' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER usage_capacity AFTER INSERT OR UPDATE OR DELETE ON room_night_usage
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION enforce_nightly_capacity();
CREATE CONSTRAINT TRIGGER stock_capacity AFTER UPDATE ON stock_nights
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION enforce_nightly_capacity();
CREATE VIEW inventory_snapshot AS
 SELECT s.hotel_id,s.type_code,s.night,s.total_units,
 count(u.allocation_id)::integer AS reserved_units, count(u.block_id)::integer AS blocked_units,
 s.total_units-count(u.room_id)::integer AS available_units,s.version
 FROM stock_nights s LEFT JOIN room_night_usage u USING(hotel_id,type_code,night)
 GROUP BY s.hotel_id,s.type_code,s.night,s.total_units,s.version;
CREATE TABLE grpc_deliveries (
 event_id uuid_v4 PRIMARY KEY REFERENCES outbox(id), hotel_id hotel_code NOT NULL,
 type_code room_type_code NOT NULL, night date NOT NULL,
 slot_id varchar(30) NOT NULL CHECK(slot_id ~ '^slot-[0-9]{8}-1400$'),
 available_units integer NOT NULL CHECK(available_units>=0),
 epoch_ms bigint NOT NULL CHECK(epoch_ms>0), stock_version bigint NOT NULL CHECK(stock_version>0),
 acknowledged_at timestamptz, ack_code varchar(40), current_available integer,
 UNIQUE(hotel_id,type_code,night,stock_version), UNIQUE(hotel_id,type_code,night,epoch_ms)
);
COMMIT;
