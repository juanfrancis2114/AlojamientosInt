const fs=require('node:fs'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const c=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
(async()=>{
 const base='https://'+(process.argv.includes('--containerapps')?c.containerApps.hosts.gateway:c.hosts.gateway)+'/api/v2',input={alojamientoId:'HTL-KAWSAY-73330C559FFB73C1',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:'2026-11-17',fechaFin:'2026-11-20',cantidadHabitaciones:1,ocupantes:{adultos:1,ninos:0}},report=[];
 for(const web of [false,true]){
  const r=await fetch(base+'/alojamientos/availability',{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':c.apiKey,...(web?{'X-Web-Bridge-Channel':createHmac('sha256',c.webBridgeSecret).update('kawsay-web-pricing').digest('hex')}:{})},body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});
  const b=await r.json();assert.equal(r.status,200,JSON.stringify(b));assert.equal(b.desglosePrecio.precioNoche,'50.00');assert.equal(b.precioTotalCotizado,web?'178.50':'150.00');
  report.push({channel:web?'web':'booking',pricePerNight:b.desglosePrecio.precioNoche,total:b.precioTotalCotizado,iva:b.desglosePrecio.ivaValor,municipal:b.desglosePrecio.tasaMunicipal});
 }
 fs.writeFileSync('artifacts/azure-microservices/booking-base-price-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),report},null,2));console.log(JSON.stringify(report));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
