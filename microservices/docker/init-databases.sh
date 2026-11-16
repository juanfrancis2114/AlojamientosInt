#!/bin/sh
set -eu
# Solo inicialización de un volumen NUEVO. Cada login tiene una contraseña diferente.
for service in catalog rooms inventory orders reception pricing housekeeping clients; do
  secret_name="$(printf '%s' "$service" | tr '[:lower:]' '[:upper:]')_DB_PASSWORD"
  password="$(printenv "$secret_name")"
  test "${#password}" -ge 32
  db="alojamientos_$service"
  owner="ms_${service}_owner"
  login="ms_${service}_app"
  is_reception=false
  if [ "$service" = reception ]; then is_reception=true; fi
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    --set=db="$db" --set=owner="$owner" --set=login="$login" --set=password="$password" <<'SQL'
SELECT format('CREATE ROLE %I NOLOGIN', :'owner') \gexec
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'login', :'password') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db', :'owner') \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', :'db') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', :'db', :'login') \gexec
SQL
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db" \
    --set=owner="$owner" --set=login="$login" --set=service="$service" --set=is_reception="$is_reception" <<'SQL'
SELECT format('SET ROLE %I', :'owner') \gexec
\i /opt/alojamientos/sql/common.sql
\set model /opt/alojamientos/sql/ms_ :service .sql
\i :model
\i /opt/alojamientos/sql/runtime.sql
\if :is_reception
\i /opt/alojamientos/sql/reception-checkin.sql
\endif
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'login') \gexec
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', :'login') \gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', :'login') \gexec
SQL
done
