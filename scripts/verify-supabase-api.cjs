const c=require('../artifacts/azure-microservices/private.json');
(async()=>{for(const [host,path,body,internal] of [
 [c.hosts.gateway,'/api/v2/alojamientos/health'],
 [c.hosts.gateway,'/api/v2/alojamientos/HTL-KAWSAY-F3F134CF3913788C/inventario?desde=2026-11-12&hasta=2026-11-14'],
 [c.hosts.ms_inventory,'/command',{action:'snapshot',input:{hotel:'HTL-KAWSAY-F3F134CF3913788C',start:'2026-11-12',end:'2026-11-14'},context:{timeoutMs:15000}},true],
 [c.hosts.gateway,'/api/v2/alojamientos/availability',{alojamientoId:'HTL-KAWSAY-001',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:new Date(Date.now()+14*86400000).toISOString().slice(0,10),fechaFin:new Date(Date.now()+16*86400000).toISOString().slice(0,10),ocupantes:{adultos:1,ninos:0}}],
 ]){const start=performance.now();const r=await fetch('https://'+host+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(internal?{'X-Internal-Key':c.internalKey}:{'X-API-Key':c.apiKey})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(60000)});const b=await r.json();console.log(JSON.stringify({path,ms:Math.round(performance.now()-start),http:r.status,status:b.status,semaforo:b.semaforo,code:b.code,detail:b.detail,noches:b.noches,available:b.estaDisponible}));}})().catch(e=>{console.error(e.message);process.exitCode=1;});
