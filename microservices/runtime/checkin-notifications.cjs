const {uuid,fail,rpc}=require('./shared.cjs');
async function enqueue(t,o,client,body,actor,response){
 const count=body.huespedes_reales;
 const max=o.ocupantes.adultos+(o.ocupantes.ninos||0);
 if(!Number.isInteger(count)||count<1||count>max)fail(422,'VALIDATION_FAILED','huespedes_reales debe estar entre 1 y los ocupantes reservados');
 const observations=body.observaciones||'Huesped presentado en mostrador de recepcion y habitacion entregada';
 if(typeof observations!=='string'||observations.length>500)fail(400,'VALIDATION_FAILED','Observaciones de hasta 500 caracteres');
 const payload={external_order_id:o.external_order_id,client_id:client.client_id,estado:'CONFIRMADO_ASISTIDO',huespedes_reales:count,admin_id:actor.sub,fecha_checkin:response.checkInHora,observaciones:observations};
 await t('INSERT INTO reception_notifications(order_id,event_id,payload) VALUES($1,$2,$3) ON CONFLICT(order_id) DO NOTHING',[o.orderId,uuid(),payload]);
}
function worker(store){
 let busy=false,stopping=false;
 async function tick(){
  if(busy||stopping||!process.env.BOOKING_CHECKIN_URL_TEMPLATE)return;
  busy=true;
  try{
   const rows=await store.q("UPDATE reception_notifications SET locked_until=now()+interval '30 seconds' WHERE order_id IN (SELECT order_id FROM reception_notifications WHERE state='PENDING' AND next_at<=now() AND (locked_until IS NULL OR locked_until<now()) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 5) RETURNING *");
   for(const row of rows){
    let status=null,error='DELIVERY_FAILED';
    try{
     const order=await rpc('ms_orders','internalGet',{ref:row.order_id});
     if(order.estado==='CONFIRMED'){
      const stay=(await store.q('SELECT payload FROM service_records WHERE id=$1',['stay:'+row.order_id]))[0]?.payload;
      if(!stay?.response)throw Error('LOCAL_CHECKIN_PENDING');
      await rpc('ms_orders','transition',{orderId:order.orderId,expected:'CONFIRMED',state:'CHECKED_IN',fields:{habitacionAsignada:stay.response.habitacionAsignada}});
      await store.q("UPDATE stays SET state='CHECKED_IN',checked_in_at=$2 WHERE order_id=$1",[order.orderId,stay.response.checkInHora]);
     }else if(order.estado!=='CHECKED_IN'&&order.estado!=='CHECKED_OUT')throw Error('LOCAL_CHECKIN_PENDING');
     const template=process.env.BOOKING_CHECKIN_URL_TEMPLATE;
     const url=new URL(template.replace('{external_order_id}',encodeURIComponent(row.payload.external_order_id)));
     if(process.env.NODE_ENV==='production'&&url.protocol!=='https:')throw Error('HTTPS_REQUIRED');
     const key=process.env.BOOKING_CHECKIN_API_KEY||process.env.BOOKING_API_KEY;
     if(!key)throw Error('API_KEY_MISSING');
     const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':key,'Idempotency-Key':row.event_id,'X-Correlation-ID':row.event_id},body:JSON.stringify(row.payload),signal:AbortSignal.timeout(5000)});
     status=r.status;const text=await r.text();let result;try{result=text?JSON.parse(text):{};}catch{throw Error('INVALID_ACK');}
     if(status!==200||result.success===false||result.acknowledged===false||result.error||result.code==='UNAUTHORIZED')throw Error('ACK_REJECTED');
     if(result.vertical&&String(result.vertical).toUpperCase()!=='ALOJAMIENTOS')throw Error('ACK_VERTICAL_MISMATCH');
     if(result.external_order_id&&result.external_order_id!==row.payload.external_order_id)throw Error('ACK_ORDER_MISMATCH');
     if(result.client_id&&result.client_id!==row.payload.client_id)throw Error('ACK_CLIENT_MISMATCH');
     await store.q("UPDATE reception_notifications SET state='DELIVERED',attempts=attempts+1,last_status=200,last_error=NULL,delivered_at=now(),locked_until=NULL WHERE order_id=$1",[row.order_id]);
     continue;
    }catch(e){error=status===401?'AUTH_REJECTED':status===404?'REMOTE_ROUTE_OR_ORDER_NOT_FOUND':['LOCAL_CHECKIN_PENDING','HTTPS_REQUIRED','API_KEY_MISSING','INVALID_ACK','ACK_VERTICAL_MISMATCH','ACK_ORDER_MISMATCH','ACK_CLIENT_MISMATCH'].includes(e.message)?e.message:'DELIVERY_FAILED';}
    await store.q("UPDATE reception_notifications SET attempts=attempts+1,last_status=$2,last_error=$3,next_at=now()+($4::int*interval '1 second'),locked_until=NULL WHERE order_id=$1",[row.order_id,status,error,Math.min(300,2**Math.min(row.attempts+1,8))]);
   }
  }finally{busy=false;}
 }
 const timer=setInterval(()=>tick().catch(()=>{}),Number(process.env.CHECKIN_POLL_MS||2000));timer.unref();
 return async()=>{stopping=true;clearInterval(timer);while(busy)await new Promise(r=>setTimeout(r,20));};
}
module.exports={enqueue,worker};
