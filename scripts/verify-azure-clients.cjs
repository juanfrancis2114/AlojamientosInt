const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const config=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
const base='https://'+config.hosts.gateway+'/api/v2';let checks=0;
async function call(route,body,key,authorized=true){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Correlation-ID':randomUUID(),...(authorized?{'X-API-Key':config.apiKey}:{'X-API-Key':'invalid-audit-key'}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json(),headers:r.headers};}
function check(condition,message){assert.ok(condition,message);checks++;console.log('OK '+message);}
(async()=>{
 const suffix=randomUUID().replace(/-/g,'').slice(0,9),guest={nombre:'Auditoria Integracion',email:'azure-'+suffix+'@example.com',identificacion:('AZ'+suffix).toUpperCase(),telefono:'+593991234567'},query='/clientes?email='+encodeURIComponent(guest.email)+'&identificacion='+guest.identificacion;
 check((await call(query,undefined,undefined,false)).status===401,'GET clientes rechaza otra clave');
 check((await call('/clientes',guest,undefined,false)).status===401,'POST clientes rechaza otra clave');
 check((await call(query)).status===404,'GET huesped inexistente404');
 const created=await call('/clientes',guest);check(created.status===201&&/^[0-9a-f-]{36}$/.test(created.body.client_id),'POST crea ficha con UUID real201');
 const found=await call(query);check(found.status===200&&found.body.client_id===created.body.client_id&&found.body.nombre===guest.nombre,'GET recupera la ficha del huesped');
 const duplicate=await Promise.all([call('/clientes',guest),call('/clientes',guest)]);check(duplicate.every(r=>r.status===200&&r.body.client_id===created.body.client_id),'Repetir POST no duplica huesped');
 check((await call('/clientes',{...guest,identificacion:'ZZ'+suffix.toUpperCase()})).status===409,'Identidad contradictoria409');
 const start=new Date(Date.now()+3*86400000).toISOString().slice(0,10),end=new Date(Date.parse(start)+86400000).toISOString().slice(0,10),input={alojamientoId:'HTL-KAWSAY-001',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,ocupantes:{adultos:1,ninos:0}};
 const quote=await call('/alojamientos/availability',input);check(quote.status===200&&quote.body.estaDisponible,'Cotizacion sigue operativa');
 const order={...input,client_id:created.body.client_id,cotizacionId:quote.body.cotizacionId,totalPagar:quote.body.precioTotalCotizado,saga_id:'clients-audit-'+randomUUID(),huespedTitular:{nombreCompleto:guest.nombre,tipoDocumento:'PASAPORTE',identificacion:guest.identificacion,email:guest.email,telefono:guest.telefono}};
 let reserved;
 try{const key=randomUUID(),r=await call('/alojamientos/orders/create',order,key);check(r.status===201,'Compra con client_id real201');reserved=r.body;check(reserved.guest_client_id===created.body.client_id,'Reserva conserva la ficha local del huesped');const repeated=await call('/alojamientos/orders/create',order,key);check(repeated.status===201&&repeated.body.orderId===reserved.orderId&&repeated.headers.get('idempotent-replayed')==='true','Replay no duplica orden ni cliente');}
 finally{if(reserved)check((await call('/alojamientos/orders/'+reserved.external_order_id+'/cancel',{solicitadoPor:'SAGA_ORCHESTRATOR'},randomUUID())).status===200,'Reserva de auditoria cancelada y cupo liberado');}
 check((await call('/alojamientos/admin/recepcion/notificaciones')).status===200,'Estado de notificaciones disponible para administracion');
 check((await call('/alojamientos/admin/recepcion/'+randomUUID()+'/checkin',{huespedes_reales:1},undefined,false)).status===401,'Check-in presencial rechaza otra clave');
 const panel=await fetch('https://'+config.hosts.gateway+'/recepcion');check(panel.status===200&&(await panel.text()).includes('Confirmar llegada presencial'),'Panel de recepcion publicado en Azure');
 fs.writeFileSync('artifacts/azure-microservices/clients-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),checks,clientDeduplication:true,orderLink:true,receptionPanel:true,bookingCentralCheckinVerified:false},null,2));
 console.log(checks+' comprobaciones Azure aprobadas. Callback real queda sujeto a Booking Central.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
