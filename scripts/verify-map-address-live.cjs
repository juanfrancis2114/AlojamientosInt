const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const c=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
 const hosts=[c.containerApps.hosts.gateway,c.hosts.gateway];
 const denied=await fetch('https://'+c.containerApps.hosts.ms_catalog+'/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'geocode',input:{latitud:0,longitud:0}}),signal:AbortSignal.timeout(120000)});
 assert.equal(denied.status,401,'Catalog commands must require the internal key');console.log('OK catalogo rechaza comandos sin credencial: HTTP401');
 for(const host of hosts){
  const response=await fetch('https://'+host+'/api/v2/alojamientos/admin/web/geocode',{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':c.apiKey},body:JSON.stringify({latitud:-0.2202,longitud:-78.5123}),signal:AbortSignal.timeout(120000)});
  const rows=await response.json();assert.equal(response.status,200,'Geocoding '+host+' HTTP '+response.status+' '+JSON.stringify(rows));
  assert.ok(rows[0]?.direccion,'No se devolvio direccion');assert.ok(rows[0].direccion.length<=200);
  console.log(JSON.stringify({host,reverse:true,address:rows[0].direccion,street:rows[0].calle,hotelDataChanged:false}));
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
