-- Aditiva. Aplicar antes de habilitar CANONICAL_API_ENABLED en PostgreSQL.
BEGIN;
CREATE TABLE IF NOT EXISTS public.integracion_canonica (
 id varchar PRIMARY KEY, kind varchar NOT NULL, data text NOT NULL
);
CREATE INDEX IF NOT EXISTS integracion_canonica_kind ON public.integracion_canonica(kind);
ALTER TABLE public.integracion_canonica ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integracion_canonica FROM PUBLIC;
COMMIT;
