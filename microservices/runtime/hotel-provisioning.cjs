const {fail,hash,nights,rpc,get,put}=require('./shared.cjs');
function validate(input,key){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key||''))fail(400,'VALIDATION_FAILED','Idempotency-Key debe ser UUID v4');
 const text=(field,min,max)=>{if(typeof input[field]!=='string')fail(400,'VALIDATION_FAILED','Campo obligatorio: '+field);const s=input[field].trim();if(s.length<min||s.length>max||/[\u0000-\u001f]/.test(s))fail(400,'VALIDATION_FAILED','Campo invalido: '+field);return s;};
 const b={nombre:text('nombre',3,150),destino:text('destino',2,80),direccion:text('direccion',5,200),descripcion:input.descripcion===undefined?'':text('descripcion',0,2000),precioPorNoche:input.precioPorNoche,habitaciones:input.habitaciones,adultos:input.adultos,ninos:input.ninos??0,estrellas:input.estrellas??3,desde:input.desde,hasta:input.hasta,foto:input.foto||''};
 if(typeof b.precioPorNoche!=='string'||! /^(?:0|[1-9]\d{0,8})\.\d{2}$/.test(b.precioPorNoche)||Number(b.precioPorNoche)<=0)fail(400,'VALIDATION_FAILED','Precio debe ser Money positivo, por ejemplo 75.00');
 for(const [k,min,max]of[['habitaciones',1,50],['adultos',1,20],['ninos',0,10],['estrellas',1,5]])if(!Number.isInteger(b[k])||b[k]<min||b[k]>max)fail(400,'VALIDATION_FAILED','Campo numerico invalido: '+k);
 nights(b.desde,b.hasta);
 if(input.amenidades!==undefined)b.amenidades=require('./amenities.cjs')(input.amenidades);
 if(input.coordenadasGps!==undefined)b.coordenadasGps=require('./coordinates.cjs')(input.coordenadasGps);
 if(b.foto){try{const u=new URL(b.foto);if(u.protocol!=='https:'||u.username||u.password||b.foto.length>2000)throw Error();}catch{fail(400,'VALIDATION_FAILED','La foto debe ser una URL HTTPS');}}
 return b;
}
module.exports=async(store,input,key,context)=>{
 const b=validate(input,key),id='HTL-KAWSAY-'+hash(key.toLowerCase()).slice(0,16).toUpperCase(),jobId='hotel-provision:'+key.toLowerCase(),fingerprint=hash(b);
 await store.tx(async t=>{
  const old=await get(t,jobId);if(old&&old.fingerprint!==fingerprint)fail(409,'CONFLICT','La misma clave ya se uso para otros datos');
  if(!old)await put(t,jobId,'hotel_provision',{id,fingerprint,input:b,state:'PREPARING'});
  await t("INSERT INTO hotels(hotel_id,provider_id,name,destination,address,property_type,stars,description,active) VALUES($1,$2,$3,$4,$5,'HOTEL',$6,$7,false) ON CONFLICT(hotel_id) DO NOTHING",[id,process.env.NODE_ID||'NODE_ALO_KAWSAY',b.nombre,b.destino,b.direccion,b.estrellas,b.descripcion]);
  await put(t,'hotel-meta:'+id,'hotel_meta',{hotel:id,precioPorNoche:b.precioPorNoche,desde:b.desde,hasta:b.hasta,amenidades:b.amenidades||[],...(b.coordenadasGps?{coordenadasGps:b.coordenadasGps}:{})});
  if(b.foto)await t('INSERT INTO hotel_media(hotel_id,url,position) VALUES($1,$2,0) ON CONFLICT(hotel_id,position) DO NOTHING',[id,b.foto]);
 });
 let job=await get(store.q,jobId);
 if(job.state==='READY')return {...job.result,replayed:true};
 try{
  await rpc('ms_rooms','provision',{hotel:id,type:'SUITE_DELUXE',count:b.habitaciones,adults:b.adultos,children:b.ninos},context);
  await rpc('ms_pricing','provision',{hotel:id,type:'SUITE_DELUXE',price:b.precioPorNoche,adults:b.adultos},context);
  await rpc('ms_inventory','snapshot',{hotel:id,type:'SUITE_DELUXE',start:b.desde,end:b.hasta},context);
  await store.q('UPDATE hotels SET active=true,updated_at=now(),version=version+1 WHERE hotel_id=$1 AND active=false',[id]);
  await rpc('ms_inventory','load',{hotel:id,type:'SUITE_DELUXE',start:b.desde,end:b.hasta},context);
  const result={alojamientoId:id,nombre:b.nombre,destino:b.destino,tipoHabitacionCodigo:'SUITE_DELUXE',planTarifaCodigo:'FLEX_BB',habitaciones:b.habitaciones,precioPorNoche:b.precioPorNoche,desde:b.desde,hasta:b.hasta,estado:'PUBLICADO',stock:'EN_COLA',catalogoUrl:'/api/v2/alojamientos/'+id};
  await store.tx(t=>put(t,jobId,'hotel_provision',{...job,state:'READY',result}));
  return {...result,replayed:false};
 }catch(e){await store.tx(t=>put(t,jobId,'hotel_provision',{...job,state:'RETRYABLE',lastError:e.code||'PROVIDER_DISABLED'}));throw e;}
};
