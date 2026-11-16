BEGIN;
CREATE TABLE clients (
 client_id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(),
 nombre varchar(120) NOT NULL,
 email varchar(254) NOT NULL UNIQUE CHECK(email=lower(email)),
 identificacion varchar(20) NOT NULL UNIQUE,
 telefono varchar(25) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
