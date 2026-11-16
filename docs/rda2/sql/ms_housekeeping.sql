BEGIN;
CREATE TABLE room_readiness (
 hotel_id hotel_code NOT NULL, room_id uuid_v4 NOT NULL,
 state varchar(20) NOT NULL CHECK(state IN ('READY','OCCUPIED','DIRTY','CLEANING','INSPECTING','OUT_OF_SERVICE')),
 ready_at timestamptz, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 PRIMARY KEY(hotel_id,room_id)
);
CREATE TABLE cleaning_tasks (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL, room_id uuid_v4 NOT NULL,
 stay_id uuid_v4, source_event_id uuid_v4 NOT NULL UNIQUE,
 state varchar(20) NOT NULL CHECK(state IN ('PENDING','CLEANING','INSPECTING','COMPLETED','BLOCKED')),
 checkout_at timestamptz NOT NULL, due_at timestamptz NOT NULL CHECK(due_at>=checkout_at),
 started_at timestamptz, disinfected_at timestamptz, inspected_at timestamptz, completed_at timestamptz,
 inventory_block_id uuid_v4, assigned_subject varchar(200),
 FOREIGN KEY(hotel_id,room_id) REFERENCES room_readiness(hotel_id,room_id),
 CHECK(started_at IS NULL OR started_at>=checkout_at),
 CHECK(disinfected_at IS NULL OR (started_at IS NOT NULL AND disinfected_at>=started_at)),
 CHECK(inspected_at IS NULL OR (disinfected_at IS NOT NULL AND inspected_at>=disinfected_at)),
 CHECK(state<>'COMPLETED' OR (completed_at IS NOT NULL AND inspected_at IS NOT NULL AND completed_at>=inspected_at))
);
CREATE INDEX cleaning_due ON cleaning_tasks(due_at) WHERE state<>'COMPLETED';
COMMIT;
