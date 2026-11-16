const {fail,uuid}=require('./shared.cjs');
module.exports=async({q})=>{
 if(!(await q('SELECT id FROM room_types LIMIT 1')).length){await q("INSERT INTO room_types(hotel_id,code,name,adult_capacity,child_capacity) VALUES('HTL-KAWSAY-001','SUITE_DELUXE','Suite Deluxe',2,1)");for(let i=1;i<=2;i++)await q("INSERT INTO rooms(id,hotel_id,type_code,room_number) VALUES($1,'HTL-KAWSAY-001','SUITE_DELUXE',$2)",[uuid(),String(400+i)]);}
 return async(action,b)=>{
  if(action==='all')return {types:await q('SELECT * FROM room_types'),rooms:await q('SELECT * FROM rooms')};
  const types=await q('SELECT * FROM room_types WHERE hotel_id=$1 AND active=true',[b.hotel]);
  if(!types.length)fail(404,'NOT_FOUND','Alojamiento o tipo inexistente');
  if(action==='type'){const t=types.find(t=>t.code===b.type);if(!t)fail(404,'NOT_FOUND','Tipo inexistente');return t;}
  return {alojamientoId:b.hotel,habitaciones:await Promise.all(types.map(async t=>({codigo:t.code,nombre:t.name,capacidadAdultos:t.adult_capacity,capacidadNinos:t.child_capacity,precioBaseNoche:'120.00',habitacionesTotales:Number((await q('SELECT count(*)::int AS n FROM rooms WHERE hotel_id=$1 AND type_code=$2 AND active=true',[b.hotel,t.code]))[0].n)})))};
 };
};
