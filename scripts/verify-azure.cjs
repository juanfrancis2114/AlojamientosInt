// Auditoría remota. Sin --mutations solo lee health/catálogo/cotización.
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const fs=require('node:fs');const YAML=require('yaml');const Ajv=require('ajv');const addFormats=require('ajv-formats');
const base=(process.argv[2]||'').replace(/\/$/,'');if(!base.startsWith('https://'))throw Error('Indica URL HTTPS base /api/v2');
const contract=YAML.parse(fs.readFileSync('contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml','utf8')),ajv=new Ajv({strict:false});addFormats(ajv);ajv.addSchema({$id:'canonical',components:contract.components});
function schema(name,body){const validator=ajv.getSchema('canonical#/components/schemas/'+name);assert.ok(validator(body),JSON.stringify(validator.errors));}
async function call(path,body,key){const t=performance.now(),r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(process.env.API_KEY?{'X-API-Key':process.env.API_KEY}:{}),...(key?{'Idempotency-Key':key}:{}),'X-Correlation-ID':'azure-verification-'+randomUUID()},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json(),headers:r.headers,ms:performance.now()-t};}
(async()=>{
 // Primer request puede reflejar arranque; medir varias solicitudes con Always On.
 let health=await call('/alojamientos/health');assert.equal(health.status,200);schema('AlojamientosHealthResponseV2',health.body);
 const times=[];for(let i=0;i<3;i++){health=await call('/alojamientos/health');times.push(Math.round(health.ms));assert.equal(health.status,200);}console.log('Health público: '+health.body.status+'/'+health.body.semaforo+'; latencias ms: '+times.join(', '));
 assert.ok(times.every(n=>n<1000),'SLA de health aún no demostrado (<1s)');assert.equal(health.body.semaforo,'GREEN','Hay dependencias/entregas pendientes');
 const catalog=await call('/alojamientos?limit=5');assert.equal(catalog.status,200);schema('AlojamientoListResponseV2',catalog.body);assert.ok(catalog.body.data.length);
 const hotel=catalog.body.data[0],start=new Date(Date.now()+14*86400000).toISOString().slice(0,10),end=new Date(Date.parse(start)+2*86400000).toISOString().slice(0,10);
 const input={alojamientoId:hotel.id,tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,ocupantes:{adultos:1,ninos:0}};
 const search=await call('/alojamientos/search',{destino:hotel.destino,fechaInicio:start,fechaFin:end,adultos:1});assert.equal(search.status,200);schema('SearchAccommodationResponseV2',search.body);
 const quote=await call('/alojamientos/availability',input);assert.equal(quote.status,200);schema('AvailabilityResponseV2',quote.body);console.log('Catálogo, búsqueda y cotización canónicos OK');
 if(!process.argv.includes('--mutations'))return;
 if(!process.env.API_KEY)throw Error('Falta API_KEY de pruebas en el entorno, no en argumentos');
 assert.ok(quote.body.estaDisponible,'Sin cupo para auditoría');
 const key=randomUUID(),order={...input,cotizacionId:quote.body.cotizacionId,totalPagar:quote.body.precioTotalCotizado,saga_id:'azure-audit-'+randomUUID(),huespedTitular:{nombreCompleto:'Auditoria Integracion',tipoDocumento:'PASAPORTE',identificacion:'TEST12345',email:'auditoria@example.com',telefono:'+593991234567'}};
 let created;
 try{
  const r=await call('/alojamientos/orders/create',order,key);assert.equal(r.status,201);created=r.body;schema('OrderDetailV2',created);assert.ok(r.ms<=3000,'SLA compra >3000ms');
  const replay=await call('/alojamientos/orders/create',order,key);assert.equal(replay.status,201);assert.equal(replay.headers.get('idempotent-replayed'),'true');assert.deepEqual(replay.body,created);console.log('Compra201 y replay exacto OK; '+Math.round(r.ms)+'ms');
 }finally{
  if(created){const cancelKey=randomUUID(),payload={solicitadoPor:'SAGA_ORCHESTRATOR',motivo:'Fin de auditoría autorizada de integración'},cancel=await call('/alojamientos/orders/'+created.external_order_id+'/cancel',payload,cancelKey);assert.equal(cancel.status,200);schema('CancelOrderResponseV2',cancel.body);assert.equal(cancel.body.montoReembolsado,created.total);const replay=await call('/alojamientos/orders/'+created.external_order_id+'/cancel',payload,cancelKey);assert.deepEqual(replay.body,cancel.body);console.log('Compensación100% y cancelación idempotente OK');}
 }
 const status=await call('/alojamientos/admin/stock/status');assert.equal(status.status,200);console.log('Outbox: '+JSON.stringify(status.body)+'; confirmar recepción con Booking.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
