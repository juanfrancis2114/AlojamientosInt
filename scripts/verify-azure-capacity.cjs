const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const config=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
const base='https://'+config.hosts.gateway+'/api/v2';
async function call(route,body,key){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-API-Key':config.apiKey,'X-Correlation-ID':'capacity-audit-'+randomUUID(),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json()};}
(async()=>{
 const start=new Date(Date.now()+20*86400000).toISOString().slice(0,10),end=new Date(Date.parse(start)+86400000).toISOString().slice(0,10);
 const input={alojamientoId:'HTL-KAWSAY-001',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,cantidadHabitaciones:2,ocupantes:{adultos:2,ninos:0}};
 const q=await call('/alojamientos/availability',input);assert.equal(q.status,200);assert.ok(q.body.estaDisponible,'Need two free demonstration rooms for isolated audit');
 const fixture=randomUUID().replace(/-/g,'').slice(0,9);
 const order={...input,cotizacionId:q.body.cotizacionId,totalPagar:q.body.precioTotalCotizado,saga_id:'capacity-'+randomUUID(),huespedTitular:{nombreCompleto:'Auditoria Cupo',tipoDocumento:'PASAPORTE',identificacion:('CP'+fixture).toUpperCase(),email:'capacity-'+fixture+'@example.com',telefono:'+593991234567'}};
 let created;
 try{
  const r=await call('/alojamientos/orders/create',order,randomUUID());assert.equal(r.status,201,r.body.code||r.body.detail);created=r.body;
  const denied=await call('/alojamientos/orders/create',{...order,saga_id:'capacity-'+randomUUID()},randomUUID());assert.equal(denied.status,409);assert.equal(denied.body.code,'OUT_OF_STOCK');
  console.log('OK Azure: capacidad agotada devuelve409 OUT_OF_STOCK, sin doble reserva');
 }finally{
  if(created){
   const route='/alojamientos/orders/'+created.external_order_id+'/cancel',body={solicitadoPor:'SAGA_ORCHESTRATOR'},key=randomUUID();
   const a=await call(route,body,key),b=await call(route,body,key),c=await call(route,body,randomUUID());
   assert.equal(a.status,200);assert.deepEqual(b.body,a.body);assert.equal(c.body.yaCancelada,true);
   console.log('OK Azure: cancelacion repetida es idempotente y devuelve yaCancelada:true');
  }
 }
 const restored=await call('/alojamientos/availability',input);assert.equal(restored.body.habitacionesRemanentes,q.body.habitacionesRemanentes);
 console.log('OK Azure: todas las habitaciones de prueba fueron liberadas');
 fs.writeFileSync('artifacts/azure-microservices/capacity-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),outOfStock409:true,idempotentCancellation:true,restoredStock:true},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
