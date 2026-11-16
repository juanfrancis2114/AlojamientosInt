const {uuid,fail,paginate}=require('./shared.cjs');
module.exports=async({q,tx})=>{
  if(!(await q('SELECT id FROM hotels LIMIT 1')).length)await q("INSERT INTO hotels(hotel_id,provider_id,name,destination,address,property_type,stars,description) VALUES('HTL-KAWSAY-001','kawsay-local','Kawsay Quito Demo','Quito','Dirección de pruebas','HOTEL',4,'Hotel ficticio para integración local')");
  function card(h){return {id:h.hotel_id,nombre:h.name,destino:h.destination,direccion:h.address,tipoPropiedad:h.property_type,estrellas:h.stars,precioPorNoche:'120.00',moneda:'USD',permitePaquete:true,descuentoMaximo:15,checkInPermitidoDesde:'14:00',checkOutHoraMaxima:'11:00',actualizadoEn:new Date(h.updated_at).toISOString(),amenidades:[],fotos:[]};}
  return async(action,b)=>{
    const hotels=(await q('SELECT * FROM hotels WHERE active=true ORDER BY hotel_id')).map(card);
    if(action==='list'){let data=hotels;if(b.destino)data=data.filter(h=>h.destino.toLowerCase().includes(b.destino.toLowerCase()));if(b.actualizadoDesde)data=data.filter(h=>h.actualizadoEn>=b.actualizadoDesde);return paginate(data,b);}
    if(action==='detail'){const h=hotels.find(h=>h.id===b.hotel);if(!h)fail(404,'NOT_FOUND','Alojamiento inexistente');return {...h,zonaHoraria:'America/Guayaquil',descripcion:'Hotel ficticio de integración',galeriaFotos:[],proveedor:{id:'kawsay-local',nombre:'Kawsay Estancias'}};}
    if(action==='categories')return [{id:'cat-hotel',nombre:'Hotel',slug:'hotel',orden:1}];
    if(action==='reviews'){const data=await q('SELECT * FROM stay_reviews WHERE hotel_id=$1',[b.hotel]);return {alojamientoId:b.hotel,scorePromedio:data.length?data.reduce((s,r)=>s+Number(r.score),0)/data.length:0,totalResenas:data.length,metadata:paginate(data,b).metadata,resenas:paginate(data,b).data.map(r=>({id:r.id,autorNombre:r.public_author,calificacionGlobal:Number(r.score),fecha:new Date(r.created_at).toISOString().slice(0,10),comentario:r.comment,estadiaVerificada:true}))};}
    if(action==='review')return tx(async t=>{if((await t('SELECT id FROM stay_reviews WHERE order_id=$1',[b.orderId])).length)fail(409,'CONFLICT','La reserva ya tiene reseña');const id=uuid();await t('INSERT INTO stay_reviews(id,hotel_id,order_id,customer_subject,public_author,score,comment,verified_at) VALUES($1,$2,$3,$4,$5,$6,$7,now())',[id,b.hotel,b.orderId,b.subject,'Huésped verificado',b.calificacionGlobal,b.comentario]);return {id,autorNombre:'Huésped verificado',calificacionGlobal:b.calificacionGlobal,fecha:new Date().toISOString().slice(0,10),comentario:b.comentario,estadiaVerificada:true};});
    fail(404,'NOT_FOUND','Operación de catálogo desconocida');
  };
};
