// Integration probe: public hotel address only; never changes hotel data.
const fs=require('node:fs'),assert=require('node:assert/strict');
const c=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
(async()=>{
 const call=async()=>{const r=await fetch('https://'+c.hosts.ms_catalog+'/command',{method:'POST',headers:{'Content-Type':'application/json','X-Internal-Key':c.internalKey},body:JSON.stringify({action:'geocode',input:{query:'Plaza Grande, Quito, Ecuador'},context:{correlation:require('crypto').randomUUID()}}),signal:AbortSignal.timeout(20000)});const b=await r.json();assert.equal(r.status,200,JSON.stringify(b));return b;};
 const first=await call();console.log(JSON.stringify({keys:Object.keys(first),result:first}));
 const second=await call();assert.deepEqual(first,second);console.log('OK respuesta repetida conservada por cache; sin modificar alojamientos');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
