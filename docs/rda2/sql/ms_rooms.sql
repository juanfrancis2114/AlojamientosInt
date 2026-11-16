BEGIN;
CREATE TABLE room_types (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 code room_type_code NOT NULL, name varchar(100) NOT NULL, description varchar(1000),
 adult_capacity integer NOT NULL CHECK(adult_capacity BETWEEN 1 AND 20),
 child_capacity integer NOT NULL DEFAULT 0 CHECK(child_capacity BETWEEN 0 AND 10),
 beds varchar(100), square_meters integer CHECK(square_meters BETWEEN 5 AND 1000),
 active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 UNIQUE(hotel_id,code)
);
CREATE TABLE rooms (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 type_code room_type_code NOT NULL, room_number varchar(30) NOT NULL,
 active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 UNIQUE(hotel_id,room_number), UNIQUE(hotel_id,id),
 FOREIGN KEY(hotel_id,type_code) REFERENCES room_types(hotel_id,code)
);
-- Definición física en ms_rooms; cupo vendible y bloqueos SOLO en ms_inventory.
COMMIT;
