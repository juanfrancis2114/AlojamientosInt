const {fail,get,put,hash}=require('./shared.cjs');
module.exports=async({q,tx},b)=>{
 const reverse=b.latitud!==undefined||b.longitud!==undefined;
 const point=reverse?require('./coordinates.cjs')({latitud:b.latitud,longitud:b.longitud}):null;
 const query=String(b.query||'').trim();
 if(!reverse&&(query.length<5||query.length>200))fail(400,'VALIDATION_FAILED','Escribe una direccion de 5 a 200 caracteres');
 const cacheId=reverse?'geocode-reverse:'+hash([point.latitud.toFixed(6),point.longitud.toFixed(6)]):'geocode-v2:'+hash(query.toLowerCase()),cached=await get(q,cacheId);
 if(cached&&cached.until>Date.now())return cached.results;
 await tx(async t=>{
  await t("SELECT pg_advisory_xact_lock(62719341)");
  const last=await get(t,'geocode-rate');
  if(last?.until>Date.now())fail(429,'RATE_LIMITED','Espera un segundo antes de buscar otra direccion');
  await put(t,'geocode-rate','geocode_rate',{until:Date.now()+1100});
 });
 const url=new URL(reverse?(process.env.NOMINATIM_REVERSE_URL||'https://nominatim.openstreetmap.org/reverse'):(process.env.NOMINATIM_SEARCH_URL||'https://nominatim.openstreetmap.org/search'));
 url.search=new URLSearchParams(reverse?{lat:String(point.latitud),lon:String(point.longitud),format:'jsonv2',addressdetails:'1',zoom:'18',layer:'address','accept-language':'es'}:{q:query,format:'jsonv2',addressdetails:'1',limit:'5',countrycodes:'ec','accept-language':'es'}).toString();
 let results;
 try{
  const r=await fetch(url,{headers:{'User-Agent':'KawsayEstancias/1.0 (hotel address selection)','Accept':'application/json'},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error();
  const data=await r.json();
  const format=p=>{
   const a=p.address||{},street=a.road||a.pedestrian||a.residential||a.footway||a.path;
   const parts=[street&&[street,a.house_number].filter(Boolean).join(' '),a.neighbourhood||a.suburb,a.city||a.town||a.village,a.state];
   const direccion=([...new Set(parts.filter(Boolean))].join(', ')||p.display_name||'').slice(0,200);
   return {nombre:p.display_name||direccion,direccion,calle:street||null,latitud:Number(p.lat),longitud:Number(p.lon)};
  };
  results=(reverse?(data.error?[]:[data]):data).map(format).filter(p=>Number.isFinite(p.latitud)&&Number.isFinite(p.longitud)&&p.direccion);
 }catch{fail(503,'PROVIDER_DISABLED','No se pudo consultar la direccion; conserva el punto y revisa el campo Direccion');}
 await tx(t=>put(t,cacheId,'geocode_cache',{until:Date.now()+86400000,results}));
 return results;
};
