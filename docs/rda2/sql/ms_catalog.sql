BEGIN;
CREATE TABLE hotels (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL UNIQUE,
 provider_id varchar(60) NOT NULL, name varchar(150) NOT NULL,
 destination varchar(80) NOT NULL, address varchar(200) NOT NULL,
 property_type varchar(60) NOT NULL, stars integer NOT NULL CHECK(stars BETWEEN 1 AND 5),
 description varchar(2000), latitude numeric(9,6) CHECK(latitude BETWEEN -90 AND 90),
 longitude numeric(9,6) CHECK(longitude BETWEEN -180 AND 180),
 timezone varchar(40) NOT NULL DEFAULT 'America/Guayaquil' CHECK(timezone='America/Guayaquil'),
 checkin_time time NOT NULL DEFAULT '14:00' CHECK(checkin_time='14:00'),
 checkout_time time NOT NULL DEFAULT '11:00' CHECK(checkout_time='11:00'),
 active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hotels_sync ON hotels(updated_at,hotel_id);
CREATE TABLE hotel_media (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL REFERENCES hotels(hotel_id),
 url text NOT NULL, position integer NOT NULL CHECK(position>=0), UNIQUE(hotel_id,position)
);
CREATE TABLE amenities (code varchar(60) PRIMARY KEY, name varchar(100) NOT NULL);
CREATE TABLE hotel_amenities (
 hotel_id hotel_code REFERENCES hotels(hotel_id), amenity_code varchar(60) REFERENCES amenities(code),
 PRIMARY KEY(hotel_id,amenity_code)
);
CREATE TABLE stay_reviews (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL REFERENCES hotels(hotel_id),
 order_id uuid_v4 NOT NULL UNIQUE, customer_subject varchar(200) NOT NULL,
 public_author varchar(100) NOT NULL, score numeric(3,1) NOT NULL CHECK(score BETWEEN 1 AND 10),
 comment varchar(2000) NOT NULL CHECK(length(comment)>=10), verified_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
 -- order_id es lógico: verificar CHECKED_OUT con ms_orders; ninguna FK remota.
);
COMMIT;
