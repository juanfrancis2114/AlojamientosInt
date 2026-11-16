BEGIN;
CREATE TABLE rate_plans (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 type_code room_type_code NOT NULL, code rate_plan_code NOT NULL,
 name varchar(100) NOT NULL, regime varchar(30) NOT NULL CHECK(regime IN
 ('SOLO_HABITACION','DESAYUNO_INCLUIDO','MEDIA_PENSION','PENSION_COMPLETA','TODO_INCLUIDO')),
 payment_model varchar(30) NOT NULL CHECK(payment_model IN ('PREPAGO','PAGO_EN_HOTEL','GARANTIA_TARJETA')),
 base_occupancy integer NOT NULL CHECK(base_occupancy BETWEEN 1 AND 20),
 base_night_price money_amount NOT NULL, extra_adult money_amount NOT NULL DEFAULT 0,
 free_child_max_age integer NOT NULL DEFAULT 5 CHECK(free_child_max_age BETWEEN 0 AND 17),
 child_supplement money_amount NOT NULL DEFAULT 0, refundable boolean NOT NULL,
 cancellation_hours integer NOT NULL CHECK(cancellation_hours BETWEEN 0 AND 720),
 late_penalty_percent numeric(5,2) NOT NULL CHECK(late_penalty_percent BETWEEN 0 AND 100),
 taxes_included boolean NOT NULL DEFAULT false CHECK(NOT taxes_included),
 is_default boolean NOT NULL DEFAULT false, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 UNIQUE(hotel_id,type_code,code)
);
CREATE UNIQUE INDEX one_default_plan ON rate_plans(hotel_id,type_code) WHERE is_default;
-- El índice asegura A LO SUMO uno; activación de tipo requiere EXACTAMENTE uno por servicio.
CREATE TABLE nightly_rates (
 hotel_id hotel_code NOT NULL, type_code room_type_code NOT NULL, plan_code rate_plan_code NOT NULL,
 night date NOT NULL, price money_amount NOT NULL,
 min_stay integer NOT NULL DEFAULT 1 CHECK(min_stay BETWEEN 1 AND 30),
 max_stay integer NOT NULL DEFAULT 30 CHECK(max_stay BETWEEN min_stay AND 30),
 closed_arrival boolean NOT NULL DEFAULT false, closed_departure boolean NOT NULL DEFAULT false,
 stop_sell boolean NOT NULL DEFAULT false, min_advance_hours integer NOT NULL DEFAULT 0 CHECK(min_advance_hours BETWEEN 0 AND 8760),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0), PRIMARY KEY(hotel_id,type_code,plan_code,night),
 FOREIGN KEY(hotel_id,type_code,plan_code) REFERENCES rate_plans(hotel_id,type_code,code)
);
CREATE TABLE promotion_contracts (
 provider_id varchar(60) PRIMARY KEY, enabled boolean NOT NULL,
 max_discount_percent numeric(5,2) NOT NULL CHECK(max_discount_percent BETWEEN 0 AND 50),
 enabled_destinations jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(enabled_destinations)='array'),
 valid_from date NOT NULL, valid_until date NOT NULL CHECK(valid_until>=valid_from),
 conditions varchar(500), commercial_contact jsonb,
 updated_at timestamptz NOT NULL DEFAULT now(), CHECK(enabled OR max_discount_percent=0)
);
CREATE TABLE quotes (
 id uuid_v4 PRIMARY KEY DEFAULT gen_random_uuid(), hotel_id hotel_code NOT NULL,
 type_code room_type_code NOT NULL, plan_code rate_plan_code NOT NULL,
 request_fingerprint char(64) NOT NULL, customer_subject varchar(200), client_id varchar(200),
 start_date date NOT NULL, end_date date NOT NULL CHECK(end_date>start_date AND end_date-start_date BETWEEN 1 AND 30),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10), pricing_snapshot jsonb NOT NULL,
 subtotal money_amount NOT NULL, vat_value money_amount NOT NULL,
 municipal_fee money_amount NOT NULL, discount money_amount NOT NULL DEFAULT 0, total money_amount NOT NULL,
 currency char(3) NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 CHECK(expires_at=created_at+interval '30 minutes'),
 CHECK(vat_value=round(subtotal*0.15,2)), CHECK(municipal_fee=2.00*(end_date-start_date)*quantity),
 CHECK(total=subtotal+vat_value+municipal_fee-discount)
 -- Inmutables, sin reserva de cupo; cada plan/cantidad/ocupantes/fechas queda en fingerprint.
);
CREATE TABLE quote_nights (
 quote_id uuid_v4 REFERENCES quotes(id), night date NOT NULL, price money_amount NOT NULL,
 PRIMARY KEY(quote_id,night)
);
COMMIT;
