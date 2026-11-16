// Read-only diagnostic. Never prints credentials or guest information.
const fs=require('node:fs'),{Client}=require('pg');
const c=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
const u=new URL(c.supabase.connectionString),role=c.supabase.roles.inventory;
u.username=role.login+'.'+decodeURIComponent(u.username).split('.').slice(1).join('.');u.password=role.password;
const client=new Client({connectionString:u.href,ssl:{rejectUnauthorized:true,ca:c.supabase.ca},connectionTimeoutMillis:15000});
(async()=>{await client.connect();
 const lease=(await client.query("SELECT payload FROM service_records WHERE id='delivery-lease'")).rows[0]?.payload;
 console.log(JSON.stringify({leaseRemainingMs:Math.max(0,(lease?.until||0)-Date.now()),pending:(await client.query('SELECT count(*)::int AS count,max(attempts) AS attempts,min(next_at) AS next FROM stock_deliveries WHERE rest_ack=false OR amqp_ack=false')).rows[0],channels:(await client.query('SELECT rest_ack,amqp_ack,count(*)::int AS count FROM stock_deliveries WHERE rest_ack=false OR amqp_ack=false GROUP BY rest_ack,amqp_ack')).rows}));
 console.log(JSON.stringify({events:(await client.query("SELECT o.published_at,o.payload->>'reason' AS reason,o.payload->>'unidadesDisponibles' AS units,d.attempts,d.next_at FROM outbox o JOIN stock_deliveries d ON d.id=o.id WHERE d.rest_ack=false OR d.amqp_ack=false ORDER BY o.occurred_at LIMIT 10")).rows}));
 if(process.argv.includes('--retry-rest')){
  const e=(await client.query('SELECT o.*,d.version FROM outbox o JOIN stock_deliveries d ON d.id=o.id WHERE d.rest_ack=false ORDER BY o.occurred_at,d.version LIMIT 1')).rows[0];
  if(e){const p=e.payload,url=new URL('/api/v2/inventory/stock',c.checkinUrlTemplate||'https://booking-core-api.azurewebsites.net');
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':c.apiKey,'X-Event-ID':e.id,'X-Stock-Version':String(e.version),'X-Correlation-ID':e.correlation_id},body:JSON.stringify({item_id:p.alojamientoId+':'+p.tipoHabitacionCodigo,available_units:p.unidadesDisponibles,date:p.fecha,reason:p.reason}),signal:AbortSignal.timeout(10000)});
   const text=await r.text();console.log(JSON.stringify({restStatus:r.status,ack:text.slice(0,600)}));
  }
 }
})().catch(()=>{console.error('Stock diagnostic failed');process.exitCode=1;}).finally(()=>client.end());
