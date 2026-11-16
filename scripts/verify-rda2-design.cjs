// Verifica SOLO el diseño de Paso 0 en PostgreSQL WASM aislado, sin red/.env.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const YAML = require('yaml');
const { PGlite } = require('@electric-sql/pglite');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const services = ['ms_catalog','ms_rooms','ms_inventory','ms_orders','ms_reception','ms_pricing','ms_housekeeping'];
const contractDir = 'contracts/canonical/rda2-v2.2.0';
const digest = p => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
let checks = 0;
function ok(value, message) { assert.ok(value, message); checks++; }
async function reject(pg, sql) { await assert.rejects(pg.exec(sql)); checks++; }
(async () => {
  const manifest = JSON.parse(read(contractDir + '/manifest.json'));
  for (const [file, sha] of Object.entries(manifest.sha256)) ok(digest(contractDir + '/' + file) === sha, 'Huella canónica ' + file);
  const api = YAML.parse(read(contractDir + '/alojamientos-openapi-v2.yaml'));
  ok(api.info.version === '2.2.0', 'Versión canónica');
  ok(api.components.schemas.OrderDetailV2.required.includes('external_order_id'), 'ID externo canónico');
  const proto = read(contractDir + '/inventory.proto');
  for (const rpc of ['PushStockUpdate','StreamInventoryChanges','GetSlotAvailability']) ok(proto.includes('rpc ' + rpc), 'RPC ' + rpc);
  ok(/string slot_id = 7;/.test(proto), 'slot_id en snapshot completo');
  let operations = 0;
  const matrix = read('docs/rda2/operaciones-canonicas.md');
  for (const [route, methods] of Object.entries(api.paths)) {
    for (const [method, operation] of Object.entries(methods)) if (operation.operationId) {
      operations++; ok(matrix.includes('`' + operation.operationId + '`'), 'Matriz ' + operation.operationId);
      ok(matrix.includes('`' + method.toUpperCase() + ' ' + route + '`'), 'Ruta ' + route);
    }
  }
  const master = read('docs/rda2/sql/master.sql');
  const ids = Array.from({length: 6}, () => crypto.randomUUID());
  for (const service of services) {
    ok(master.includes('\\ir ' + service + '.sql'), 'Maestro incluye ' + service);
    const pg = new PGlite();
    try {
      await pg.exec(read('docs/rda2/sql/common.sql'));
      await pg.exec(read('docs/rda2/sql/' + service + '.sql'));
      const tables = (await pg.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rows;
      ok(tables.length > 4, 'Tablas de ' + service);
      ok((await pg.query("SELECT canonical_version FROM schema_manifest")).rows[0].canonical_version === '2.2.0', 'Manifiesto SQL');
      // Las restricciones remotas solo pueden ser IDs lógicos: todas las FKs locales.
      const remote = await pg.query("SELECT count(*)::int AS n FROM information_schema.referential_constraints WHERE constraint_catalog <> unique_constraint_catalog");
      ok(remote.rows[0].n === 0, 'Sin FK entre bases');
      await reject(pg, "SELECT '10.001'::money_amount");
      await reject(pg, "SELECT '-1.00'::money_amount");
      await reject(pg, "SELECT '1000000000.00'::money_amount");
      await reject(pg, "SELECT 'c1a2b3c4-d5e6-7890-1234-567890abcdef'::uuid_v4");
      await reject(pg, "SELECT 'orders'::hotel_code");
      ok((await pg.query("SELECT round(480::numeric*0.15,2)+480+8 AS total")).rows[0].total === '560.00', 'Precio exacto');
      ok((await pg.query("SELECT round(0.005::numeric,2) AS amount")).rows[0].amount === '0.01', 'Redondeo half-up positivo');
      if (service === 'ms_catalog') {
        await reject(pg, "INSERT INTO hotels(hotel_id,provider_id,name,destination,address,property_type,stars,timezone) VALUES('HTL-TEST-001','hotel-demo','Prueba','Quito','Demo','HOTEL',3,'Pacific/Galapagos')");
      }
      if (service === 'ms_inventory') {
        await pg.exec(`INSERT INTO room_projection VALUES ('HTL-TEST-001','${ids[0]}','SUITE',1,true),('HTL-TEST-001','${ids[1]}','SUITE',1,true);
          INSERT INTO stock_nights(hotel_id,type_code,night,total_units) VALUES('HTL-TEST-001','SUITE','2030-01-01',1);
          INSERT INTO allocations(id,hotel_id,order_id,operation_id,state,start_date,end_date,quantity,reconcile_after)
          VALUES('${ids[2]}','HTL-TEST-001','${ids[3]}','${ids[4]}','HELD','2030-01-01','2030-01-02',1,now());`);
        await pg.exec(`INSERT INTO room_night_usage VALUES('HTL-TEST-001','${ids[0]}','SUITE','2030-01-01','${ids[2]}',NULL)`);
        ok((await pg.query('SELECT available_units FROM inventory_snapshot')).rows[0].available_units === 0, 'Última habitación queda sin cupo');
        await reject(pg, `INSERT INTO room_night_usage VALUES('HTL-TEST-001','${ids[0]}','SUITE','2030-01-01','${ids[2]}',NULL)`);
        await reject(pg, `INSERT INTO room_night_usage VALUES('HTL-TEST-001','${ids[1]}','SUITE','2030-01-01','${ids[2]}',NULL)`);
        ok((await pg.query('SELECT count(*)::int AS n FROM room_night_usage')).rows[0].n === 1, 'Fallo no deja consumo adicional');
        await pg.exec('DELETE FROM room_night_usage');
        ok((await pg.query('SELECT available_units FROM inventory_snapshot')).rows[0].available_units === 1, 'Liberación recupera cupo');
      }
      if (service === 'ms_orders') {
        const prefix = '171234567';
        const sum = [...prefix].reduce((s,c,i) => { let d = +c*(i%2===0?2:1); return s+(d>9?d-9:d); },0);
        const cedula = prefix + ((10-sum%10)%10);
        ok((await pg.query('SELECT valid_cedula($1) AS valid', [cedula])).rows[0].valid, 'Cédula módulo10 válida');
        ok(!(await pg.query('SELECT valid_cedula($1) AS valid', [prefix + ((+cedula[9]+1)%10)])).rows[0].valid, 'Cédula con verificador erróneo');
        const insert = `INSERT INTO idempotency_requests(client_id,key,operation,target,request_hash,state)
          VALUES('booking','${ids[0]}','CREATE_ORDER','orders/create','${'a'.repeat(64)}','IN_PROGRESS')`;
        await pg.exec(insert);
        await reject(pg, insert);
        await reject(pg, `UPDATE idempotency_requests SET expires_at=first_seen_at+interval '23 hours'`);
        await reject(pg, `UPDATE idempotency_requests SET state='COMPLETED'`);
        await pg.exec('BEGIN; UPDATE feed_counter SET last_value=last_value+1; ROLLBACK;');
        ok((await pg.query('SELECT last_value::text AS n FROM feed_counter')).rows[0].n === '0', 'Rollback no deja salto en contador de feed');
      }
      if (service === 'ms_pricing') {
        await reject(pg, "INSERT INTO promotion_contracts(provider_id,enabled,max_discount_percent,valid_from,valid_until) VALUES('demo',false,10,'2030-01-01','2030-12-31')");
      }
      if (service === 'ms_housekeeping') {
        await pg.exec(`INSERT INTO room_readiness VALUES('HTL-TEST-001','${ids[0]}','DIRTY',NULL,1)`);
        await reject(pg, `INSERT INTO cleaning_tasks(hotel_id,room_id,source_event_id,state,checkout_at,due_at,completed_at)
          VALUES('HTL-TEST-001','${ids[0]}','${ids[1]}','COMPLETED','2030-01-01T11:00:00-05:00','2030-01-01T14:00:00-05:00','2030-01-01T13:00:00-05:00')`);
      }
      console.log('OK ' + service + ': DDL PostgreSQL aislado y restricciones');
    } finally { await pg.close(); }
  }
  console.log(`${checks} comprobaciones; ${services.length} modelos independientes; ${operations} operaciones REST. Sin red ni cambios a producción.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
