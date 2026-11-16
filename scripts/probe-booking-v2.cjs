// Negative authentication probes only: no real order or stock is changed.
const {randomUUID}=require('node:crypto');
if(!process.argv.includes('--negative-auth')){console.log('Desactivado por defecto: Booking acepto una clave invalida y un ID inexistente en la prueba anterior. Requiere --negative-auth y coordinacion con Booking.');process.exit(0);}
(async()=>{for(const path of ['/api/v2/reservas/'+randomUUID()+'/checkin','/api/v2/inventory/stock']){
 const r=await fetch('https://booking-core-api.azurewebsites.net'+path,{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':'kawsay-invalid-key-'+randomUUID()},body:'{}',signal:AbortSignal.timeout(15000)});
 const t=await r.text();let b;try{b=JSON.parse(t);}catch{b={};}
 console.log(path.replace(/[0-9a-f-]{36}/g,'<nonexistent-order>'),r.status,r.headers.get('content-type'),JSON.stringify(b),t.startsWith('<')?'HTML':'' );
}})().catch(e=>{console.error(e.name);process.exitCode=1;});
