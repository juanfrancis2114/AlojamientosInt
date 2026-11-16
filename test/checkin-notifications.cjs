const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),{randomUUID}=require('node:crypto'),{setTimeout:delay}=require('node:timers/promises');
process.env.INTEGRATION_DATA_DIR=path.resolve('data/checkin-notification-test-'+randomUUID());
process.env.NODE_ENV='development';
const {PGlite}=require('@electric-sql/pglite');
(async()=>{let server,stop,db;try{
 db=new PGlite();await db.exec(fs.readFileSync('microservices/sql/reception-checkin.sql','utf8'));
 const id=randomUUID(),event=randomUUID(),payload={external_order_id:'ORD-HTL-UNIT',client_id:randomUUID(),estado:'CONFIRMADO_ASISTIDO',huespedes_reales:1,admin_id:'recepcionista-hotel',fecha_checkin:new Date().toISOString(),observaciones:'Prueba controlada'};
 await db.query('INSERT INTO reception_notifications(order_id,event_id,payload) VALUES($1,$2,$3)',[id,event,payload]);
 let calls=0;const requests=[];
 server=http.createServer(async(req,res)=>{let b='';for await(const c of req)b+=c;requests.push({body:JSON.parse(b),key:req.headers['x-api-key'],intent:req.headers['idempotency-key'],url:req.url});calls++;res.setHeader('Content-Type','application/json');if(calls===1){res.writeHead(401);res.end('{"error":"Unauthorized"}');}else if(calls===2)res.end('{"acknowledged":true,"vertical":"ATRACCIONES"}');else res.end(JSON.stringify({acknowledged:true,vertical:'ALOJAMIENTOS',external_order_id:payload.external_order_id,client_id:payload.client_id}));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 process.env.BOOKING_CHECKIN_URL_TEMPLATE='http://127.0.0.1:'+server.address().port+'/api/v2/reservas/{external_order_id}/checkin';process.env.BOOKING_CHECKIN_API_KEY='unit-key-private';process.env.CHECKIN_POLL_MS='25';
 const shared=require('../microservices/runtime/shared.cjs'),original=shared.rpc;shared.rpc=async()=>({estado:'CHECKED_IN'});
 const moduleUnderTest=require('../microservices/runtime/checkin-notifications.cjs');shared.rpc=original;
 stop=moduleUnderTest.worker({q:async(sql,args)=>(await db.query(sql,args)).rows});
 let rejected=false,delivered=false;
 for(let i=0;i<220;i++){const row=(await db.query('SELECT * FROM reception_notifications WHERE order_id=$1',[id])).rows[0];if(row.last_error==='ACK_VERTICAL_MISMATCH'){assert.equal(row.state,'PENDING');rejected=true;}if(row.state==='DELIVERED'){delivered=true;break;}await delay(50);}
 assert.ok(rejected,'ACK de ATRACCIONES debe permanecer pendiente');assert.ok(delivered,'ACK de ALOJAMIENTOS debe confirmar');assert.equal(calls,3);assert.deepEqual(requests[0].body,payload);assert.ok(requests.every(r=>r.key==='unit-key-private'&&r.intent===event&&r.url==='/api/v2/reservas/ORD-HTL-UNIT/checkin'));
 console.log('OK: 401 conserva pendiente; ACK de otra vertical rechazado; ACK correcto confirma; clave, body e idempotencia conservados en tres intentos v2');
}finally{await stop?.();server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));await db?.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
