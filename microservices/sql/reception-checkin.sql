CREATE TABLE IF NOT EXISTS reception_notifications (
 order_id uuid PRIMARY KEY,
 event_id uuid NOT NULL UNIQUE,
 payload jsonb NOT NULL,
 state varchar(20) NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','DELIVERED')),
 attempts integer NOT NULL DEFAULT 0,
 next_at timestamptz NOT NULL DEFAULT now(),
 locked_until timestamptz,
 last_status integer,
 last_error varchar(80),
 delivered_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reception_notifications_pending ON reception_notifications(next_at) WHERE state='PENDING';
