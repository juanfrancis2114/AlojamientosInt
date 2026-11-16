const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto');
const env=require('dotenv').parse(fs.readFileSync('.env.microservices'));
const docker=process.env.DOCKER_BIN||path.join(process.env.LOCALAPPDATA,'Programs/DockerDesktop/resources/bin/docker.exe');
const compose=['compose','--env-file','.env.microservices','-f','compose.microservices.yml'];
const names=['catalog','rooms','inventory','orders','reception','pricing','housekeeping'];let count=0;
function check(ok,message){assert.ok(ok,message);count++;console.log('OK '+message);}
function command(args){return spawnSync(docker,args,{encoding:'utf8',maxBuffer:1024*1024});}
const base='http://127.0.0.1:'+(env.GATEWAY_PORT||3000)+'/api/v2';
async function api(route,body,key){const t=performance.now(),r=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-API-Key':env.API_KEY,...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});return {status:r.status,body:await r.json(),ms:performance.now()-t,headers:r.headers};}
(async()=>{
 const images=[];
 for(const service of [...names.map(n=>'ms_'+n),'gateway']){const name=(env.DOCKERHUB_NAMESPACE||'kawsay-local')+'/alojamientos-'+service+':'+(env.IMAGE_TAG||'2.2.0'),result=command(['image','inspect',name]);assert.equal(result.status,0,'Imagen ausente '+name);const info=JSON.parse(result.stdout)[0];check(info.Os==='linux'&&info.Architecture==='amd64','Imagen Linux/amd64 '+service);check(info.Config.User==='node','Usuario no root '+service);check(info.Config.Env.includes('SERVICE_NAME='+service),'Proceso propio '+service);check(!info.Config.Env.some(e=>/^(API_KEY|DATABASE_URL|MICROS_INTERNAL_KEY|RABBITMQ_URL)=/.test(e)),'Imagen sin secretos '+service);images.push({name,id:info.Id,architecture:info.Architecture,os:info.Os});}
 const databases=command([...compose,'exec','-T','postgres','psql','-U','provisioner','-d','postgres','-tAc',"SELECT datname FROM pg_database WHERE datname LIKE 'alojamientos_%' ORDER BY datname"]);assert.equal(databases.status,0);check(databases.stdout.trim().split(/\r?\n/).length===7,'Siete bases PostgreSQL reales');
 const forbidden=command([...compose,'exec','-T','postgres','sh','-c','PGPASSWORD="$CATALOG_DB_PASSWORD" psql -h 127.0.0.1 -U ms_catalog_app -d alojamientos_orders -c "SELECT 1"']);check(forbidden.status!==0&&forbidden.stderr.includes('permission denied'),'El login de catálogo no puede entrar en la base de órdenes');
 let r=await api('/alojamientos/health');check(r.status===200&&r.body.semaforo==='GREEN','Gateway y siete servicios saludables');check(r.ms<1000,'Health público <1s');
 r=await api('/alojamientos?limit=5');check(r.status===200&&r.body.data.length>0,'Catálogo servido desde contenedores');const hotel=r.body.data[0].id;
 const start=new Date(Date.now()+18*86400000).toISOString().slice(0,10),end=new Date(Date.parse(start)+2*86400000).toISOString().slice(0,10),input={alojamientoId:hotel,tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,ocupantes:{adultos:2,ninos:0}};
 r=await api('/alojamientos/availability',input);check(r.status===200&&r.body.estaDisponible,'Cotización remota entre contenedores');const quote=r.body;
 const key=randomUUID(),order={...input,cotizacionId:quote.cotizacionId,totalPagar:quote.precioTotalCotizado,saga_id:'docker-audit-'+randomUUID(),huespedTitular:{nombreCompleto:'Auditoria Docker',tipoDocumento:'PASAPORTE',identificacion:'TEST12345',email:'audit@example.com',telefono:'+593991234567'}};
 let created;
 try{r=await api('/alojamientos/orders/create',order,key);check(r.status===201,'Reserva201 en contenedores');created=r.body;check(r.ms<=3000,'Compra <=3000ms en Docker');const repeat=await api('/alojamientos/orders/create',order,key);check(repeat.status===201&&repeat.headers.get('idempotent-replayed')==='true'&&repeat.body.orderId===created.orderId,'Replay sin doble consumo en PostgreSQL real');}
 finally{if(created){r=await api('/alojamientos/orders/'+created.external_order_id+'/cancel',{solicitadoPor:'SAGA_ORCHESTRATOR'},randomUUID());check(r.status===200&&r.body.montoReembolsado===created.total,'Compensación100% restaura inventario');}}
 r=await api('/alojamientos/availability',input);check(r.body.habitacionesRemanentes===quote.habitacionesRemanentes,'Cupo restaurado por microservicio de inventario');
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/docker-microservices-report.json',JSON.stringify({checks:count,verifiedAt:new Date().toISOString(),images,localBase:base,externalBookingVerified:false},null,2));console.log(count+' comprobaciones Docker reales aprobadas. Sin publicar imágenes ni consumir Azure.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
