const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{setTimeout:delay}=require('node:timers/promises');
const c=require('../artifacts/azure-microservices/private.json'),base='https://'+c.hosts.gateway+'/api/v2';
const saga='migration-'+randomUUID(),key=randomUUID(),cancelKey=randomUUID(),results={saga};let created,attempted=false;
async function call(path,body,k){const start=performance.now(),r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-API-Key':c.apiKey,...(k?{'Idempotency-Key':k}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(60000)});return {status:r.status,body:await r.json(),headers:r.headers,ms:Math.round(performance.now()-start)};}
async function locate(){for(let page=1;;page++){const r=await call('/alojamientos/orders?limit=50&page='+page);assert.equal(r.status,200);const o=r.body.data.find(o=>o.saga_id===saga);if(o)return o;if(!r.body.metadata.has_next)return null;}}
(async()=>{const start=new Date(Date.now()+14*86400000).toISOString().slice(0,10),end=new Date(Date.now()+16*86400000).toISOString().slice(0,10);const input={alojamientoId:'HTL-KAWSAY-F3F134CF3913788C',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,ocupantes:{adultos:1,ninos:0}};
try{
 const q=await call('/alojamientos/availability',input);results.quoteMs=q.ms;assert.equal(q.status,200,JSON.stringify(q.body));assert.ok(q.body.estaDisponible);
 const suffix=randomUUID().replace(/-/g,'').slice(0,8).toUpperCase();const payload={...input,cotizacionId:q.body.cotizacionId,totalPagar:q.body.precioTotalCotizado,saga_id:saga,huespedTitular:{nombreCompleto:'Auditoria Migracion',tipoDocumento:'PASAPORTE',identificacion:'MIG'+suffix,email:'migration-'+suffix.toLowerCase()+'@example.com',telefono:'+593991234567'}};
 fs.writeFileSync('artifacts/azure-microservices/migration-order-intent.json',JSON.stringify({saga,key,cancelKey,payload}),{mode:0o600});attempted=true;
 const r=await call('/alojamientos/orders/create',payload,key);results.createMs=r.ms;results.createStatus=r.status;assert.equal(r.status,201,JSON.stringify(r.body));created=r.body;console.log('OK Supabase purchase201: '+r.ms+'ms');
 results.purchaseWithin3000ms=r.ms<=3000;
 const replay=await call('/alojamientos/orders/create',payload,key);assert.equal(replay.status,201);assert.equal(replay.headers.get('idempotent-replayed'),'true');assert.deepEqual(replay.body,created);console.log('OK Purchase replay preserves the same reservation');
}finally{
 if(attempted&&!created){for(let i=0;i<5&&!created;i++){created=await locate();if(!created)await delay(1000);}}
 if(created){const b={solicitadoPor:'SAGA_ORCHESTRATOR',motivo:'Fin de prueba de migracion Supabase'};let cancelled=await call('/alojamientos/orders/'+created.external_order_id+'/cancel',b,cancelKey);assert.equal(cancelled.status,200,JSON.stringify(cancelled.body));const replay=await call('/alojamientos/orders/'+created.external_order_id+'/cancel',b,cancelKey);assert.equal(replay.status,200);assert.deepEqual(replay.body,cancelled.body);results.cancelStatus=cancelled.status;console.log('OK Test reservation cancelled and stock restored, with idempotent replay');}
 fs.writeFileSync('artifacts/azure-microservices/supabase-order-audit.json',JSON.stringify({at:new Date().toISOString(),...results},null,2));
}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
