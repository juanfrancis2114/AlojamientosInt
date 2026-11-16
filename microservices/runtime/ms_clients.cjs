const {fail,uuid,documentValid}=require('./shared.cjs');
function identity(b,create=false){
 const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
 const identificacion=typeof b.identificacion==='string'?b.identificacion.trim().toUpperCase():'';
 if(!email&&!identificacion)fail(400,'VALIDATION_FAILED','Indica email o identificacion');
 if(email&&(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))fail(400,'VALIDATION_FAILED','Correo invalido');
 if(identificacion){const type=/^\d{10}$/.test(identificacion)?'CEDULA':/^\d{13}$/.test(identificacion)?'RUC':'PASAPORTE';if(!documentValid(type,identificacion))fail(422,'INVALID_DOCUMENT','Identificacion invalida');}
 if(create&&(!email||!identificacion))fail(400,'VALIDATION_FAILED','Email e identificacion son obligatorios');
 return {email,identificacion};
}
module.exports=async({q,tx})=>{
 async function match(t,b){
  const {email,identificacion}=identity(b);
  const rows=await t('SELECT client_id,nombre,email,identificacion,telefono FROM clients WHERE ($1<>\'\' AND email=$1) OR ($2<>\'\' AND identificacion=$2)',[email,identificacion]);
  if(rows.length>1||rows.some(r=>(email&&r.email!==email)||(identificacion&&r.identificacion!==identificacion)))fail(409,'CONFLICT','El correo y el documento no corresponden a la misma ficha');
  return rows[0];
 }
 return async(action,b)=>{
  if(action==='getById'){if(!/^[0-9a-f-]{36}$/i.test(b.id||''))fail(400,'VALIDATION_FAILED','client_id invalido');const r=(await q('SELECT client_id,nombre,email,identificacion,telefono FROM clients WHERE client_id=$1',[b.id]))[0];if(!r)fail(404,'NOT_FOUND','Huesped no encontrado');return r;}
  if(action==='find'){const r=await match(q,b);if(!r)fail(404,'NOT_FOUND','Huesped no encontrado');return r;}
  if(!['create','ensure'].includes(action))fail(404,'NOT_FOUND','Operacion de clientes inexistente');
  const id=identity(b,true),nombre=typeof b.nombre==='string'?b.nombre.trim().replace(/\s+/g,' '):'',telefono=typeof b.telefono==='string'?b.telefono.trim():'';
  if(nombre.length<2||nombre.length>120||! /^[\p{L}\p{M}][\p{L}\p{M} '\u2019.-]*$/u.test(nombre))fail(400,'VALIDATION_FAILED','Nombre de 2 a 120 caracteres, sin numeros');
  if(!(action==='ensure'&&b.telefono===undefined)&&!/^\+?[0-9 ()-]{7,25}$/.test(telefono))fail(400,'VALIDATION_FAILED','Telefono invalido');
  return tx(async t=>{
   let r=await match(t,id);if(r)return {...r,created:false};
   const rows=await t('INSERT INTO clients(client_id,nombre,email,identificacion,telefono) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING client_id,nombre,email,identificacion,telefono',[uuid(),nombre,id.email,id.identificacion,telefono]);
   r=rows[0]||await match(t,id);if(!r)fail(409,'CONFLICT','Ficha concurrente; reintenta la consulta');
   return {...r,created:rows.length===1};
  });
 };
};
