const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const config=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
const probes={ms_catalog:['list',{limit:1}],ms_rooms:['all',{}],ms_inventory:['snapshot',{hotel:'HTL-KAWSAY-001',type:'SUITE_DELUXE',start:new Date(Date.now()+7*86400000).toISOString().slice(0,10),end:new Date(Date.now()+8*86400000).toISOString().slice(0,10)}],ms_orders:['list',{limit:1}],ms_reception:['notificationStatus',{}],ms_pricing:['plans',{hotel:'HTL-KAWSAY-001',type:'SUITE_DELUXE'}],ms_housekeeping:['tasks',{}],ms_clients:['find',{email:'audit@example.com'}]};
async function request(host,route,body,internal){const start=performance.now(),r=await fetch('https://'+host+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(internal?{'X-Internal-Key':config.internalKey}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json(),ms:Math.round(performance.now()-start)};}
(async()=>{
 const results=await Promise.all(Object.entries(probes).map(async([name,[action,input]])=>{
  try{
   const host=config.hosts[name];assert.ok(host,'Missing deployment host');
   const health=await request(host,'/health');assert.equal(health.status,200);assert.equal(health.body.service,name);assert.equal(health.body.status,'UP');
   const denied=await request(host,'/command',{action,input});assert.equal(denied.status,401);
   const read=await request(host,'/command',{action,input,context:{correlation:randomUUID(),actor:{sub:'audit-service',roles:['SERVICE']}}},true);
   assert.ok(read.status===200||(name==='ms_clients'&&read.status===404),'Domain read returned '+read.status);
   console.log('OK '+name+': PostgreSQL UP, credencial interna obligatoria y lectura de dominio correcta');
   return {name,passed:true,healthMs:health.ms,readStatus:read.status};
  }catch(e){console.log('FAIL '+name+': '+e.message);return {name,passed:false,error:e.message};}
 }));
 const gateway=await request(config.hosts.gateway,'/health');assert.equal(gateway.status,200);assert.equal(gateway.body.service,'gateway');
 const report={checkedAt:new Date().toISOString(),results,gateway:{passed:true},checks:results.length*3+1,passed:results.every(r=>r.passed)};
 fs.writeFileSync('artifacts/azure-microservices/services-audit.json',JSON.stringify(report,null,2));
 assert.ok(report.passed,'Al menos un microservicio fallo');console.log(report.checks+' comprobaciones individuales Azure aprobadas');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
