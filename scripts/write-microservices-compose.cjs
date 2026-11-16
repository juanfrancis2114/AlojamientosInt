const fs = require('node:fs'),
  YAML = require('yaml');
const names = ['catalog', 'rooms', 'inventory', 'orders', 'reception', 'pricing', 'housekeeping','clients'];
const env = {
  NODE_ENV: 'production',
  HOST: '0.0.0.0',
  PORT: '8080',
  MICROS_INTERNAL_KEY: '${MICROS_INTERNAL_KEY:?Ejecutar prepare-microservices}',
  NODE_ID: '${NODE_ID:-NODE_ALO_KAWSAY}',
  SEED_DEMO: '${SEED_DEMO:-false}',
};
for (const name of names) env['MS_' + name.toUpperCase() + '_URL'] = 'http://ms_' + name + ':8080';
const services = {
  postgres: {
    platform:'linux/amd64',
    image: '${DOCKERHUB_NAMESPACE:-kawsay-local}/alojamientos-postgres:${IMAGE_TAG:-2.2.0}',
    build: { context: '.', dockerfile: 'microservices/Dockerfile.postgres' },
    environment: {
      POSTGRES_USER: 'provisioner',
      POSTGRES_PASSWORD: '${POSTGRES_PASSWORD:?Falta secreto}',
    },
    volumes: ['microservices_pg:/var/lib/postgresql/data'],
    healthcheck: {
      test: ['CMD-SHELL', 'pg_isready -h 127.0.0.1 -U provisioner -d postgres'],
      interval: '5s',
      timeout: '5s',
      retries: 30,
    },
    restart: 'unless-stopped',
  },
};
for (const name of names) {
  const upper = name.toUpperCase();
  services.postgres.environment[upper + '_DB_PASSWORD'] =
    '${' + upper + '_DB_PASSWORD:?Falta secreto}';
  services['ms_' + name] = {
    platform:'linux/amd64',
    image: '${DOCKERHUB_NAMESPACE:-kawsay-local}/alojamientos-ms_' + name + ':${IMAGE_TAG:-2.2.0}',
    build: {
      context: '.',
      dockerfile: 'microservices/Dockerfile',
      args: { SERVICE_NAME: 'ms_' + name },
    },
    environment: {
      ...env,
      SERVICE_NAME: 'ms_' + name,
      DATABASE_URL:
        'postgresql://ms_' +
        name +
        '_app:${' +
        upper +
        '_DB_PASSWORD}@postgres:5432/alojamientos_' +
        name,
      DATABASE_SSL: 'false',
    },
    depends_on: { postgres: { condition: 'service_healthy' } },
    init: true,
    restart: 'unless-stopped',
  };
  if(name==='inventory')Object.assign(services['ms_'+name].environment,{STOCK_CHANNELS:'${STOCK_CHANNELS:-}',BOOKING_REST_STOCK_URL:'${BOOKING_REST_STOCK_URL:-}',BOOKING_API_KEY:'${BOOKING_API_KEY:-${API_KEY}}',RABBITMQ_URL:'${RABBITMQ_URL:-}'});
  if(name==='reception')Object.assign(services['ms_'+name].environment,{RECEPTION_ENCRYPTION_KEY:'${RECEPTION_ENCRYPTION_KEY:?Falta secreto de recepción}',BOOKING_CHECKIN_URL_TEMPLATE:'${BOOKING_CHECKIN_URL_TEMPLATE:-}',BOOKING_CHECKIN_API_KEY:'${BOOKING_CHECKIN_API_KEY:-${API_KEY}}'});
}
services.gateway = {
  platform:'linux/amd64',
  image: '${DOCKERHUB_NAMESPACE:-kawsay-local}/alojamientos-gateway:${IMAGE_TAG:-2.2.0}',
  build: {
    context: '.',
    dockerfile: 'microservices/Dockerfile',
    args: { SERVICE_NAME: 'gateway' },
  },
  environment: { ...env, SERVICE_NAME: 'gateway',OAUTH_JWT_SECRET:'${OAUTH_JWT_SECRET:?Falta secreto}',OAUTH_CLIENT_ID:'${OAUTH_CLIENT_ID:-booking-kawsay}',OAUTH_CLIENT_SECRET:'${OAUTH_CLIENT_SECRET:?Falta secreto}',API_KEY:'${API_KEY:?Falta secreto}',STOCK_CHANNELS:'${STOCK_CHANNELS:-}' },
  ports: ['${GATEWAY_PORT:-3000}:8080'],
  depends_on: Object.fromEntries(names.map((n) => ['ms_' + n, { condition: 'service_healthy' }])),
  init: true,
  restart: 'unless-stopped',
};
fs.writeFileSync(
  'compose.microservices.yml',
  '# Siete procesos independientes, siete bases y un gateway. No publica puertos internos.\n' +
    YAML.stringify({ name: 'kawsay-microservices', services, volumes: { microservices_pg: {} } }),
);
console.log('Compose de microservicios generado sin valores secretos.');
