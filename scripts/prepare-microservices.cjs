const fs = require('node:fs'),
  crypto = require('node:crypto');
const file = '.env.microservices';
if (fs.existsSync(file)) {
  const previous=fs.readFileSync(file,'utf8');
  if(!/^CLIENTS_DB_PASSWORD=/m.test(previous))fs.appendFileSync(file,'\nCLIENTS_DB_PASSWORD='+crypto.randomBytes(32).toString('hex')+'\n');
  console.log('Configuración privada existente conservada: ' + file);
  process.exit(0);
}
const secret = () => crypto.randomBytes(32).toString('hex');
const values = {
  DOCKERHUB_NAMESPACE: 'kawsay-local',
  IMAGE_TAG: '2.2.0',
  GATEWAY_PORT: '3000',
  POSTGRES_PASSWORD: secret(),
  MICROS_INTERNAL_KEY: secret(),
  OAUTH_CLIENT_ID: 'booking-kawsay',
  OAUTH_CLIENT_SECRET: secret(),
  OAUTH_JWT_SECRET: secret(),
  RECEPTION_ENCRYPTION_KEY: secret(),
  API_KEY: secret(),
  NODE_ID: 'NODE_ALO_KAWSAY',
  SEED_DEMO: 'true',
  STOCK_CHANNELS: '',
  BOOKING_REST_STOCK_URL: 'https://booking-core-api.azurewebsites.net/api/v2/inventory/stock',
  BOOKING_API_KEY: '',
  RABBITMQ_URL: '',
};
for (const service of [
  'catalog',
  'rooms',
  'inventory',
  'orders',
  'reception',
  'pricing',
  'housekeeping',
  'clients',
])
  values[service.toUpperCase() + '_DB_PASSWORD'] = secret();
fs.writeFileSync(
  file,
  Object.entries(values)
    .map(([k, v]) => k + '=' + v)
    .join('\n') + '\n',
  { flag: 'wx', mode: 0o600 },
);
console.log(
  'Configuración privada generada en ' +
    file +
    '. No se imprimen secretos. Configura Docker Hub y los canales de stock antes de publicar.',
);
