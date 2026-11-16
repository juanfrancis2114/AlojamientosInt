const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const YAML=require('yaml');
const Ajv=require('ajv');const addFormats=require('ajv-formats');
const contract=YAML.parse(fs.readFileSync('contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml','utf8'));
const ajv=new Ajv({strict:false});addFormats(ajv);ajv.addSchema({$id:'canon',components:contract.components});
const tag=randomUUID(),file=`data/canonical-test-${tag}.sqlite`,amqpFile=`data/amqp-test-${tag}.jsonl`;
const key='test-canonical-key-at-least-32-characters',secret='test-oauth-client-secret-at-least-32',base='http://127.0.0.1:3113';
let server,mock,logs='',checks=0,restAttempts=0;const received=[];
function check(v,name){assert.ok(v,name);checks++;console.log('OK '+name);}
function conforms(name,value){const validate=ajv.getSchema('canon#/components/schemas/'+name);assert.ok(validate(value),name+JSON.stringify(validate.errors));checks++;}
async function api(path,body,headers={},method=body===undefined?'GET':'POST'){
 const start=performance.now(),res=await fetch(base+'/api/v2'+path,{method,headers:{'Content-Type':'application/json','X-API-Key':key,...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:res.status,headers:res.headers,ms:performance.now()-start,body:res.status===304?null:await res.json()};
}
async function start(stockUrl){server=spawn(process.execPath,['--require','./test/fixtures/amqp-confirm.cjs','dist/main.js'],{env:{...process.env,PORT:'3113',DATABASE_URL:'',DATABASE_SSL:'',VERCEL:'',NODE_ENV:'development',DATA_FILE:file,ADMIN_EMAIL:'admin@booking.local',ADMIN_PASSWORD:'AdminDemo2026!',JWT_SECRET:'test-legacy-secret-at-least-32-characters',SEED_DEMO:'true',CANONICAL_API_ENABLED:'true',API_KEY:key,OAUTH_CLIENT_ID:'booking-test',OAUTH_CLIENT_SECRET:secret,OAUTH_JWT_SECRET:'test-oauth-jwt-signing-secret-at-least-32',STOCK_CHANNELS:'rest,rabbitmq',BOOKING_REST_STOCK_URL:stockUrl,BOOKING_API_KEY:key,RABBITMQ_URL:'amqp://test-only',NODE_ID:'NODE_ALO_KAWSAY_TEST',STOCK_POLL_MS:'100',STOCK_INITIAL_DAYS:'0',AMQP_TEST_FILE:amqpFile},stdio:['ignore','pipe','pipe']});server.stdout.on('data',b=>logs+=b);server.stderr.on('data',b=>logs+=b);for(let i=0;i<120;i++){if(server.exitCode!==null)throw Error(logs);try{if((await api('/alojamientos/health')).status===200)return;}catch{}await delay(300);}throw Error('No inició API v2 '+logs);}
async function stop(){if(server&&server.exitCode===null){const closed=new Promise(r=>server.once('exit',r));server.kill();await closed;}}
(async()=>{try{
 fs.mkdirSync('data',{recursive:true});
 mock=http.createServer(async(req,res)=>{let text='';for await(const chunk of req)text+=chunk;restAttempts++;res.setHeader('Content-Type','application/json');if(restAttempts===1){res.writeHead(503);res.end('{"success":false}');return;}assert.equal(req.headers['x-api-key'],key);received.push({id:req.headers['x-event-id'],body:JSON.parse(text)});res.end('{"success":true}');});await new Promise(r=>mock.listen(0,'127.0.0.1',r));const stockUrl=`http://127.0.0.1:${mock.address().port}/stock`;
 await start(stockUrl);
 let r=await api('/alojamientos/health');check(r.status===200&&r.ms<1000,'Health público <1s');conforms('AlojamientosHealthResponseV2',r.body);
 r=await api('/alojamientos',undefined,{'X-API-Key':''});conforms('AlojamientoListResponseV2',r.body);const hotel=r.body.data[0].id;check(r.status===200&&r.body.data.length>0,'Catálogo público con códigos canónicos');
 check((await api('/alojamientos',undefined,{'If-None-Match':r.headers.get('etag')})).status===304,'ETag condicional');
 const startDate=new Date(Date.now()+10*86400000).toISOString().slice(0,10),endDate=new Date(Date.parse(startDate)+2*86400000).toISOString().slice(0,10);
 const input={alojamientoId:hotel,tipoHabitacionCodigo:'SUITE_DELUXE',planTarifaCodigo:'FLEX_BB',fechaInicio:startDate,fechaFin:endDate,cantidadHabitaciones:1,ocupantes:{adultos:2,ninos:0}};
 r=await api('/alojamientos/search',{destino:r.body?.data?.[0]?.destino||'Quito',fechaInicio:startDate,fechaFin:endDate,adultos:2});conforms('SearchAccommodationResponseV2',r.body);
 r=await api('/alojamientos/availability',input);check(r.status===200,'Cotización disponible');conforms('AvailabilityResponseV2',r.body);check(Math.abs(Date.parse(r.body.tarifaValidaHasta)-Date.now()-1800000)<5000,'Precio congelado 30 minutos');const quote=r.body;
 check((await api('/alojamientos/availability',{...input,currency:'EUR'})).body.code==='UNSUPPORTED_CURRENCY','Moneda incompatible422');
 check((await api('/alojamientos/availability',{...input,ocupantes:{adultos:2,ninos:0,extra:true}})).status===400,'Campos anidados desconocidos400');
 const order={...input,cotizacionId:quote.cotizacionId,totalPagar:quote.precioTotalCotizado,currency:'USD',saga_id:'saga-test-'+tag,huespedTitular:{nombreCompleto:'Cliente Ejemplo',tipoDocumento:'PASAPORTE',identificacion:'AB1234567',email:'cliente@example.com',telefono:'+593991234567'}};
 check((await api('/alojamientos/orders/create',order,{'X-API-Key':''})).status===401,'Compra sin credenciales401');
 r=await api('/oauth/token',{grant_type:'client_credentials',client_id:'booking-test',client_secret:secret,scope:'alojamientos:read'});check(r.status===200&&r.body.expires_in===900,'OAuth2 client credentials TTL15min');const readToken=r.body.access_token;
 check((await api('/alojamientos/orders/create',order,{'X-API-Key':'',Authorization:'Bearer '+readToken})).status===403,'Token sin scope book403');
 check((await api('/alojamientos/orders/create',order)).status===400,'Compra exige UUID v4 en cabecera');
 check((await api('/alojamientos/orders/create',{...order,totalPagar:Number(order.totalPagar)},{'Idempotency-Key':randomUUID()})).status===400,'Money rechaza número JSON');
 check((await api('/alojamientos/orders/create',{...order,huespedTitular:{...order.huespedTitular,tipoDocumento:'CEDULA',identificacion:'1712345670'}},{'Idempotency-Key':randomUUID()})).body.code==='INVALID_DOCUMENT','Documento módulo10 inválido422');
 const legacyLogin=await (await fetch(base+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'admin@booking.local',password:'AdminDemo2026!'})})).json();
 const priceChanged=await fetch(base+'/api/v1/admin/accommodations/'+Number(hotel.split('-').pop()),{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+legacyLogin.access_token},body:JSON.stringify({precioPorNoche:95.55})});check(priceChanged.status===200,'Cambia tarifa después de cotizar');
 const idem=randomUUID();r=await api('/alojamientos/orders/create',order,{'Idempotency-Key':idem,'X-Correlation-ID':'integration-test-create'});check(r.status===201&&r.ms<=3000,'Compra201 en <=3000ms');conforms('OrderDetailV2',r.body);const created=r.body;check(created.externalOrderId===created.external_order_id&&created.total===order.totalPagar,'Alias externo consistente y precio exacto');
 r=await api('/alojamientos/orders/create',order,{'Idempotency-Key':idem});check(r.status===201&&r.headers.get('idempotent-replayed')==='true','Replay201 confirmado');assert.deepEqual(r.body,created);checks++;
 check((await api('/alojamientos/orders/create',{...order,saga_id:'distinta'},{'Idempotency-Key':idem})).body.code==='IDEMPOTENCY_KEY_REUSED','Clave con cuerpo distinto422');
 r=await api('/alojamientos/orders?saga_id='+order.saga_id);conforms('OrderListResponseV2',r.body);check(r.body.data.length===1,'Recuperación por Saga');
 check((await api('/alojamientos/orders/'+created.codigoReserva)).body.orderId===created.orderId,'Consulta por código legible');
 const roomResult=await api(`/alojamientos/${hotel}/habitaciones`);conforms('HabitacionesResponseV2',roomResult.body);const capacity=roomResult.body.habitaciones[0].habitacionesTotales;
 const fullInput={...input,cantidadHabitaciones:Math.min(capacity,10)},fullQuote=await api('/alojamientos/availability',fullInput); // Puede no tener cupo, sí conserva precio indicativo.
 r=await api('/alojamientos/orders/create',{...order,...fullInput,cotizacionId:undefined,totalPagar:fullQuote.body.precioTotalCotizado},{'Idempotency-Key':randomUUID()});check(r.status===409&&r.body.code==='OUT_OF_STOCK','Sobreventa409 OUT_OF_STOCK');conforms('ProblemDetails',r.body);
 const cancelKey=randomUUID(),cancelBody={solicitadoPor:'SAGA_ORCHESTRATOR'};
 r=await api(`/alojamientos/orders/${created.external_order_id}/cancel`,cancelBody,{'Idempotency-Key':cancelKey});check(r.status===200&&r.body.montoReembolsado===created.total&&r.body.refundStatus==='COMPENSATED','Compensación Saga100% y cupo restaurado');conforms('CancelOrderResponseV2',r.body);const cancelled=r.body;
 r=await api(`/alojamientos/orders/${created.orderId}/cancel`,cancelBody,{'Idempotency-Key':cancelKey});check(r.headers.get('idempotent-replayed')==='true','Cancelación por otro alias conserva intención');assert.deepEqual(r.body,cancelled);checks++;
 r=await api(`/alojamientos/orders/${created.orderId}/cancel`,cancelBody,{'Idempotency-Key':randomUUID()});check(r.body.yaCancelada===true&&r.body.codigoReembolso===cancelled.codigoReembolso,'Nueva cancelación devuelve yaCancelada sin segundo reembolso');
 r=await api('/alojamientos/availability',input);check(r.body.habitacionesRemanentes===capacity,'Cancelación restaura stock');
 const concurrentBody={...order,...fullInput,cotizacionId:undefined,totalPagar:fullQuote.body.precioTotalCotizado};
 const concurrent=await Promise.all([api('/alojamientos/orders/create',concurrentBody,{'Idempotency-Key':randomUUID()}),api('/alojamientos/orders/create',concurrentBody,{'Idempotency-Key':randomUUID()})]);
 check(concurrent.filter(x=>x.status===201).length===1&&concurrent.filter(x=>x.body.code==='OUT_OF_STOCK').length===1,'Compra concurrente del último cupo: un201 y un409');
 const winner=concurrent.find(x=>x.status===201).body;check((await api('/alojamientos/orders/'+winner.orderId+'/cancel',cancelBody,{'Idempotency-Key':randomUUID()})).status===200,'Compensa compra concurrente');
 const blocked=await api('/alojamientos/admin/blocks',{alojamientoId:hotel,fechaInicio:startDate,fechaFin:endDate,cantidadHabitaciones:1});check(blocked.status===200,'Bloqueo administrativo emite inventario');check((await api('/alojamientos/admin/blocks/'+blocked.body.id,undefined,{},'DELETE')).status===200,'Desbloqueo restaura inventario');
 r=await api(`/alojamientos/${hotel}/inventario?desde=${startDate}&hasta=${endDate}`);conforms('InventarioResponseV2',r.body);check(r.body.noches.length===2,'Snapshot por noche sin día de salida');
 r=await api('/alojamientos/eventos?limit=200');conforms('AlojamientosEventosResponseV2',r.body);check(!JSON.stringify(r.body).includes('cliente@example.com')&&!JSON.stringify(r.body).includes('AB1234567'),'Feed sin PII');
 for(let i=0;i<120;i++){r=await api('/alojamientos/admin/stock/status');if(r.body.pending===0)break;await delay(150);}
 check(r.body.pending===0&&restAttempts>received.length,'Outbox reintenta fallos y confirma ambos canales');
 const amqp=fs.readFileSync(amqpFile,'utf8').trim().split('\n').map(JSON.parse);check(received.length===12&&amqp.length===12,'Reservas, cancelaciones, bloqueo y desbloqueo: dos noches por canal');
 check(new Set(received.map(x=>x.id)).size===12&&new Set(amqp.map(x=>x.id)).size===12,'ACK por canal evita duplicar entregas ya confirmadas');
 for(const transport of [received,amqp]){check(transport.every(x=>[startDate,new Date(Date.parse(startDate)+86400000).toISOString().slice(0,10)].includes(x.body.date)),'No publica noche de checkout');check(!JSON.stringify(transport).includes('AB1234567'),'Transportes sin documentos');}
 await stop();await start(stockUrl);r=await api('/alojamientos/orders/create',order,{'Idempotency-Key':idem});check(r.status===201&&r.body.orderId===created.orderId,'Idempotencia durable tras reiniciar');
 check((await fetch(base+'/api/v1/health')).status===200,'API anterior sigue disponible');
 console.log(`${checks} comprobaciones canónicas aprobadas. REST real local; RabbitMQ con doble de confirmación, sin broker externo.`);
 }finally{await stop();if(mock)await new Promise(r=>mock.close(r));for(const p of [file,amqpFile])if(fs.existsSync(p))fs.unlinkSync(p);}
})().catch(e=>{console.error(e);console.error(logs.slice(-3000));process.exitCode=1;});
