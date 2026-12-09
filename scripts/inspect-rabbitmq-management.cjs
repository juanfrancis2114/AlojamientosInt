// Read-only RabbitMQ management probe. Credentials are never printed.
const fs=require('node:fs');
(async()=>{
 const c=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
 if(!c.rabbitmqUrl)throw Error('RabbitMQ no configurado');
 const url=new URL(c.rabbitmqUrl),base='https://'+url.hostname,vhost=decodeURIComponent(url.pathname.slice(1));
 const headers={Authorization:'Basic '+Buffer.from(decodeURIComponent(url.username)+':'+decodeURIComponent(url.password)).toString('base64')};
 const overview=await fetch(base+'/api/overview',{headers,signal:AbortSignal.timeout(15000)});
 const report={managementUrl:base,overviewStatus:overview.status};
 if(overview.ok)fs.writeFileSync('artifacts/azure-microservices/ACCESO-RABBITMQ-PRIVADO.txt',[
  'ACCESO PRIVADO - RabbitMQ del bus compartido de Booking',
  'URL del panel: '+base,
  'Usuario: '+decodeURIComponent(url.username),
  'Contrasena: '+decodeURIComponent(url.password),
  '',
  'Abrir la URL en el navegador y usar estas credenciales en RabbitMQ Management.',
  'Exchanges: booking.events. Routing key: stock.updated. Cola central: q.stock.actualizado.',
  'Connections muestra conexiones, no una lista de todos los microservicios de Azure.',
  'Instancia compartida: coordinar cualquier cierre de conexiones con Booking.',
  'No purgar ni borrar colas para liberar conexiones. No publicar este archivo ni capturarlo con la contrasena visible.'
 ].join('\n'),{mode:0o600});
 if(overview.ok){const b=await overview.json();report.version=b.rabbitmq_version;report.totals=b.object_totals;
  const response=await fetch(base+'/api/exchanges/'+encodeURIComponent(vhost)+'/booking.events/bindings/source',{headers,signal:AbortSignal.timeout(15000)});
  report.bindingsStatus=response.status;
  if(response.ok)report.stockRoutes=(await response.json()).filter(b=>['stock.updated','stock.*','stock.#','#'].includes(b.routing_key)).map(b=>({destination:b.destination,routingKey:b.routing_key,type:b.destination_type}));
  for(const [name,endpoint]of [['vhostLimits','/api/vhost-limits/'+encodeURIComponent(vhost)],['userLimits','/api/user-limits/'+encodeURIComponent(decodeURIComponent(url.username))]]){
   const r=await fetch(base+endpoint,{headers,signal:AbortSignal.timeout(15000)});report[name+'Status']=r.status;
   if(r.ok){const data=await r.json();report[name]=Array.isArray(data)?data.map(x=>({value:x.value})):Object.values(data).map(x=>typeof x==='object'?x:{});}
  }
  const connections=await fetch(base+'/api/connections',{headers,signal:AbortSignal.timeout(15000)});
  if(connections.ok){const list=await connections.json();report.visibleConnections=list.length;report.kawsayConnections=list.map(x=>x.client_properties?.connection_name).filter(x=>typeof x==='string'&&/kawsay/i.test(x));}
 }
 fs.writeFileSync('artifacts/azure-microservices/rabbitmq-management-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),...report},null,2));console.log(JSON.stringify(report));
})().catch(e=>{console.error('Management probe failed: '+(e.cause?.code||e.code||e.name));process.exitCode=1;});
