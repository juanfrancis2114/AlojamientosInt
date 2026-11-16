const fs=require('node:fs');
module.exports=async({config,az},probe=false)=>{
 const credentials=await az(['account','get-access-token']);
 const endpoint='https://'+config.app+'.scm.azurewebsites.net/api/command';
 async function command(code){const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+credentials.accessToken,'Content-Type':'application/json'},body:JSON.stringify({command:code,dir:'/tmp'}),signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error('Azure regional runner HTTP '+r.status);const data=await r.json();if(data.ExitCode!==0)throw Error('Azure runner verification failed (exit '+data.ExitCode+'): '+String(data.Output||data.Error||'').replaceAll(config.apiKey,'[REDACTED]').slice(-1500));return data.Output;}
 if(probe){console.log((await command('node --version')).trim());return;}
 const program=`
 const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
 const base=${JSON.stringify('https://'+config.hosts.gateway+'/api/v2')},apiKey=${JSON.stringify(config.apiKey)};
 const results={caller:'Azure Brazil South',samples:[]};
 async function call(path,body,key){const start=performance.now();const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-API-Key':apiKey,...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json(),headers:r.headers,ms:Math.round(performance.now()-start)};}
 (async()=>{
  for(let i=0;i<3;i++){const r=await call('/alojamientos/health');assert.equal(r.status,200);results.samples.push(r.ms);}
  const start=new Date(Date.now()+14*86400000).toISOString().slice(0,10),end=new Date(Date.now()+16*86400000).toISOString().slice(0,10);
  const input={alojamientoId:'HTL-KAWSAY-001',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,ocupantes:{adultos:1,ninos:0}};
  const quote=await call('/alojamientos/availability',input);assert.equal(quote.status,200);assert.ok(quote.body.estaDisponible);results.quoteMs=quote.ms;
  const payload={...input,cotizacionId:quote.body.cotizacionId,totalPagar:quote.body.precioTotalCotizado,saga_id:'regional-audit-'+randomUUID(),huespedTitular:{nombreCompleto:'Auditoria Integracion',tipoDocumento:'PASAPORTE',identificacion:'TEST12345',email:'auditoria@example.com',telefono:'+593991234567'}},key=randomUUID();let created;
  try{const r=await call('/alojamientos/orders/create',payload,key);assert.equal(r.status,201);created=r.body;results.createMs=r.ms;results.createStatus=r.status;
   const replay=await call('/alojamientos/orders/create',payload,key);assert.equal(replay.status,201);assert.equal(replay.headers.get('idempotent-replayed'),'true');assert.deepEqual(replay.body,created);results.replayed=true;
  }finally{if(created){const body={solicitadoPor:'SAGA_ORCHESTRATOR',motivo:'Fin de auditoria regional Azure'},key=randomUUID();const r=await call('/alojamientos/orders/'+created.external_order_id+'/cancel',body,key);assert.equal(r.status,200);assert.equal(r.body.montoReembolsado,created.total);const replay=await call('/alojamientos/orders/'+created.external_order_id+'/cancel',body,key);assert.deepEqual(replay.body,r.body);results.cancelled=true;}}
  results.within3000ms=results.createMs<=3000;console.log(JSON.stringify(results));assert.ok(results.within3000ms,'Regional purchase exceeds 3000ms');
 })().catch(e=>{console.error(e.message);process.exitCode=1;});`;
 new (require('node:vm').Script)(program);
 const encoded=Buffer.from(program).toString('base64');
 const output=await command('node -e "eval(Buffer.from(\''+encoded+'\',\'base64\').toString())"');
 const report=JSON.parse(output.trim());fs.writeFileSync('artifacts/azure-microservices/azure-regional-audit.json',JSON.stringify({at:new Date().toISOString(),...report},null,2));console.log(JSON.stringify(report));
};
