const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const YAML = require('yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const Decimal = require('decimal.js');
const root = path.resolve(__dirname, '../..');
const services = [
  'ms_catalog',
  'ms_rooms',
  'ms_inventory',
  'ms_orders',
  'ms_reception',
  'ms_pricing',
  'ms_housekeeping',
  'ms_clients',
];
const dataDir = path.resolve(
  process.env.INTEGRATION_DATA_DIR || path.join(root, 'data/integration-local'),
);
const contract = YAML.parse(
  fs.readFileSync(
    path.join(root, 'contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml'),
    'utf8',
  ),
);
const configPath = path.join(dataDir, 'credentials.json');
function configuration() {
  if (process.env.MICROS_INTERNAL_KEY) {
    const role=process.env.SERVICE_NAME||'gateway';
    const required=['MICROS_INTERNAL_KEY',...(role==='gateway'?['OAUTH_JWT_SECRET','OAUTH_CLIENT_SECRET','API_KEY']:[]),...(role==='ms_reception'?['RECEPTION_ENCRYPTION_KEY']:[])];
    for (const key of required)
      if ((process.env[key] || '').length < 32)
        throw Error('Configurar secreto ' + key + ' de al menos32caracteres');
    return {
      internalKey: process.env.MICROS_INTERNAL_KEY,
      jwtSecret: process.env.OAUTH_JWT_SECRET,
      clientId: process.env.OAUTH_CLIENT_ID || 'booking-local',
      clientSecret: process.env.OAUTH_CLIENT_SECRET,
      apiKey: process.env.API_KEY,
      encryptionKey:process.env.RECEPTION_ENCRYPTION_KEY,
    };
  }
  if (process.env.NODE_ENV === 'production')
    throw Error('Secretos de microservicios requeridos en producción');
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(configPath))
    fs.writeFileSync(
      configPath,
      JSON.stringify(
        {
          internalKey: crypto.randomBytes(32).toString('hex'),
          jwtSecret: crypto.randomBytes(32).toString('hex'),
          clientId: 'booking-local',
          clientSecret: crypto.randomBytes(24).toString('hex'),
          apiKey: crypto.randomBytes(24).toString('hex'),
        },
        null,
        2,
      ),
      { mode: 0o600, flag: 'wx' },
    );
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}
const config = configuration();
class Problem extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    Object.assign(this, { status, code, extra });
  }
}
const fail = (status, code, message, extra) => {
  throw new Problem(status, code, message, extra);
};
const uuid = () => crypto.randomUUID();
const hash = (value) =>
  crypto
    .createHash('sha256')
    .update(typeof value === 'string' ? value : stable(value))
    .digest('hex');
function stable(value) {
  return JSON.stringify(sort(value));
}
function sort(value) {
  return Array.isArray(value)
    ? value.map(sort)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, sort(value[k])]),
        )
      : value;
}
const money = (value) => new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
const instant = (date, time = '14:00') => new Date(`${date}T${time}:00-05:00`);
function nights(start, end, { past = false } = {}) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start || '') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end || '') ||
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end))
  )
    fail(422, 'VALIDATION_FAILED', 'Fechas inválidas');
  if (
    new Date(start).toISOString().slice(0, 10) !== start ||
    new Date(end).toISOString().slice(0, 10) !== end
  )
    fail(422, 'VALIDATION_FAILED', 'Fecha inexistente');
  const count = (Date.parse(end) - Date.parse(start)) / 86400000;
  if (count < 1 || count > 30 || (!past && start < today()))
    fail(422, 'VALIDATION_FAILED', 'Estancia de 1 a 30 noches desde hoy en Guayaquil');
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10),
  );
}
function documentValid(type, value) {
  if (type === 'PASAPORTE') return /^[A-Z0-9]{6,12}$/.test(value || '');
  if (type === 'RUC') return /^\d{13}$/.test(value || '');
  if (type !== 'CEDULA' || !/^\d{10}$/.test(value || '')) return false;
  const sum = [...value.slice(0, 9)].reduce((s, n, i) => {
    let v = +n * (i % 2 ? 1 : 2);
    return s + (v > 9 ? v - 9 : v);
  }, 0);
  return (10 - (sum % 10)) % 10 === +value[9];
}
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: 'canonical', components: contract.components });
function propertiesOf(schema, seen = new Set()) {
  if (schema.$ref) {
    if (seen.has(schema.$ref)) return {};
    seen.add(schema.$ref);
    schema = contract.components.schemas[schema.$ref.split('/').pop()];
  }
  return Object.assign(
    {},
    schema.properties || {},
    ...(schema.allOf || []).map((s) => propertiesOf(s, new Set(seen))),
    ...(schema.oneOf || []).map((s) => propertiesOf(s, new Set(seen))),
  );
}
function unknownFields(schema, value) {
  if (schema.$ref) schema = contract.components.schemas[schema.$ref.split('/').pop()];
  if (Array.isArray(value)) {
    for (const v of value) if (schema.items) unknownFields(schema.items, v);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const props = propertiesOf(schema);
  for (const [k, v] of Object.entries(value)) {
    if (!props[k]) fail(400, 'VALIDATION_FAILED', `Campo desconocido: ${k}`);
    unknownFields(props[k], v);
  }
}
function validate(name, value) {
  const schema = contract.components.schemas[name];
  const check = ajv.getSchema(`canonical#/components/schemas/${name}`);
  if (!check(value))
    fail(400, 'VALIDATION_FAILED', 'El cuerpo no cumple el contrato', {
      invalid_params: check.errors
        .slice(0, 20)
        .map((e) => ({ name: e.instancePath || 'body', reason: e.message })),
    });
  unknownFields(schema, value);
}
async function openStore(service) {
  if (!services.includes(service)) throw Error('Servicio no permitido');
  const schema=process.env.DATABASE_SCHEMA||'public';
  const roleSchema=process.env.DATABASE_SCHEMA_MODE==='role';
  if(!/^(public|ms_(catalog|rooms|inventory|orders|reception|pricing|housekeeping|clients))$/.test(schema)||schema!=='public'&&schema!==service)throw Error('Esquema de servicio invalido');
  let db, pg;
  if (process.env.DATABASE_URL) {
    pg = require('pg');
    pg.types.setTypeParser(1082, (s) => s);
    db = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      min: 1,
      idleTimeoutMillis: 60000,
      keepAlive: true,
      connectionTimeoutMillis: 3000,
      statement_timeout: 1800,
      ssl:
        process.env.DATABASE_SSL === 'true'
          ? {
              rejectUnauthorized: true,
              ...(process.env.DATABASE_CA
                ? { ca: process.env.DATABASE_CA.replace(/\\n/g, '\n') }
                : {}),
            }
          : false,
    });
    db.close = () => db.end();
  } else {
    if (process.env.NODE_ENV === 'production') throw Error('DATABASE_URL exclusiva requerida');
    const { PGlite } = require('@electric-sql/pglite');
    db = new PGlite(path.join(dataDir, service));
  }
  const exists = await db.query('SELECT to_regclass($1) AS name',[schema+'.schema_manifest']);
  if(pg&&schema!=='public'&&roleSchema){const active=(await db.query('SELECT current_schema() AS schema')).rows[0].schema;if(active!==schema)throw Error('El usuario PostgreSQL no tiene el esquema de servicio configurado');}
  if (!exists.rows[0].name) {
    if (pg) throw Error('Falta migrar la base exclusiva de ' + service);
    await db.exec(fs.readFileSync(path.join(root, 'docs/rda2/sql/common.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(root, `docs/rda2/sql/${service}.sql`), 'utf8'));
    await db.exec(fs.readFileSync(path.join(root, 'microservices/sql/runtime.sql'), 'utf8'));
  }
  if(!pg&&service==='ms_reception')await db.exec(fs.readFileSync(path.join(root,'microservices/sql/reception-checkin.sql'),'utf8'));
  if(!pg&&['ms_pricing','ms_orders'].includes(service))await db.exec(fs.readFileSync(path.join(root,'microservices/sql/central-tax-collection.sql'),'utf8'));
  async function scoped(fn){const client=await db.connect();try{await client.query('BEGIN');await client.query('SET LOCAL search_path TO "'+schema+'", pg_catalog');const result=await fn(client);await client.query('COMMIT');return result;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
  const q = async (sql, args = []) => pg&&schema!=='public'&&!roleSchema?scoped(async client=>(await client.query(sql,args)).rows):(await db.query(sql, args)).rows;
  let gate = Promise.resolve();
  return {
    db,
    q,
    async tx(fn) {
      let release;
      const previous = gate;
      gate = new Promise((r) => (release = r));
      await previous;
      try {
        if (!pg)
          return await db.transaction(async (tx) =>
            fn(async (sql, args = []) => (await tx.query(sql, args)).rows),
          );
        const client = await db.connect();
        try {
          await client.query('BEGIN');
          if(schema!=='public')await client.query('SET LOCAL search_path TO "'+schema+'", pg_catalog');
          const result = await fn(async (sql, args = []) => (await client.query(sql, args)).rows);
          await client.query('COMMIT');
          return result;
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      } finally {
        release();
      }
    },
  };
}
async function rpc(service, action, input = {}, context = {}) {
  const index = services.indexOf(service);
  const port = Number(process.env.INTEGRATION_INTERNAL_PORT || 4011) + index;
  const target = process.env[service.toUpperCase() + '_URL'] || `http://127.0.0.1:${port}`;
  let response;
  try {
    response = await fetch(target + '/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': config.internalKey },
      body: JSON.stringify({ action, input, context }),
      signal: AbortSignal.timeout(Math.max(context.timeoutMs || 2500, Number(process.env.RPC_TIMEOUT_MS) || 0)),
    });
  } catch {
    fail(503, 'PROVIDER_DISABLED', `Servicio ${service} no disponible`);
  }
  const result = await response.json();
  if (!response.ok) throw new Problem(response.status, result.code, result.detail, result.extra);
  return result;
}
async function emit(q, key, version, type, payload, context = {}) {
  const event = uuid();
  await q(
    'INSERT INTO outbox(id,aggregate_key,aggregate_version,event_type,correlation_id,payload) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',
    [event, key, version, type, context.correlation || uuid(), payload],
  );
  return event;
}
const paginate = (data, query = {}) => {
  const page = Number(query.page || 1),
    limit = Number(query.limit || 10);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 50)
    fail(400, 'VALIDATION_FAILED', 'Paginación inválida');
  return {
    metadata: {
      total_results: data.length,
      page,
      limit,
      total_pages: Math.ceil(data.length / limit),
      has_next: page * limit < data.length,
    },
    data: data.slice((page - 1) * limit, page * limit),
  };
};
async function get(q, id) {
  return (await q('SELECT payload FROM service_records WHERE id=$1', [id]))[0]?.payload;
}
async function put(q, id, kind, value) {
  await q(
    'INSERT INTO service_records(id,kind,payload) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
    [id, kind, value],
  );
  return value;
}
async function records(q, kind) {
  return (await q('SELECT payload FROM service_records WHERE kind=$1', [kind])).map(
    (r) => r.payload,
  );
}
module.exports = {
  root,
  services,
  dataDir,
  configPath,
  config,
  contract,
  Problem,
  fail,
  uuid,
  hash,
  stable,
  money,
  Decimal,
  today,
  instant,
  nights,
  documentValid,
  validate,
  openStore,
  rpc,
  emit,
  paginate,
  get,
  put,
  records,
};
