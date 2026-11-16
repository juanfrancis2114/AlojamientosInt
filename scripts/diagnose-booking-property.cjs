// Reads catalog, availability and pending delivery metadata; never prints credentials.
const fs=require('node:fs');
const config=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
const base='https://'+config.hosts.gateway+'/api/v2',name=process.argv[2]||'PRUEBA JUEVES JUANIX';
async function request(path,body){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-API-Key':config.apiKey},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});const data=await r.json();if(!r.ok)throw Error(path+' HTTP '+r.status+' '+(data.code||''));return data;}
(async()=>{
 const found=[];let total=0;
 for(let page=1;page<=100;page++){const r=await request('/alojamientos?limit=50&page='+page);for(const h of r.data){total++;if(h.nombre.toUpperCase().includes(name.toUpperCase()))found.push({...h,pageAtLimit50:page,index:total});}if(!r.metadata?.has_next)break;}
 console.log(JSON.stringify({totalCatalog:total,found},null,2));
 for(const h of found){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const start=process.argv[3]||new Date(Date.parse(today)+7*86400000).toISOString().slice(0,10),end=process.argv[4]||new Date(Date.parse(start)+2*86400000).toISOString().slice(0,10);
  const rooms=await request('/alojamientos/'+h.id+'/habitaciones');
  const input={alojamientoId:h.id,tipoHabitacionCodigo:rooms.habitaciones[0].codigo,fechaInicio:start,fechaFin:end,cantidadHabitaciones:Number(process.argv[6]||1),ocupantes:{adultos:Number(process.argv[5]||2),ninos:0}};
  console.log(JSON.stringify({id:h.id,rooms:rooms.habitaciones,search:input,quote:await request('/alojamientos/availability',input),catalogSearch:await request('/alojamientos/search',{destino:h.destino,fechaInicio:start,fechaFin:end,adultos:input.ocupantes.adultos,ninos:0,habitaciones:input.cantidadHabitaciones})},null,2));
 }
 fs.writeFileSync('artifacts/azure-microservices/property-diagnostic.json',JSON.stringify({checkedAt:new Date().toISOString(),total,found},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
