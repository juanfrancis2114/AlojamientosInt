// Verificación aislada del broker: routing propio, NO publica stock ficticio a Booking.
const fs=require('node:fs');const {randomUUID}=require('node:crypto');const amqp=require('amqplib');
(async()=>{let connection;
 try{
  let url=process.env.RABBITMQ_URL;
  if(!url&&fs.existsSync('artifacts/azure-microservices/private.json'))url=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json')).rabbitmqUrl;
  if(!url&&process.argv[2]){const guide=fs.readFileSync(process.argv[2],'utf8');url=guide.match(/RABBITMQ_URL="(amqps:\/\/[^"\s]+)"/)?.[1];}
  if(!url)throw Error('Falta RABBITMQ_URL');
  connection=await amqp.connect(url,{timeout:10000,clientProperties:{connection_name:'Kawsay: verificacion aislada de RabbitMQ'}});connection.on('error',()=>{});
  const ch=await connection.createConfirmChannel();ch.on('error',()=>{});
  await ch.assertExchange('booking.events','topic',{durable:true});
  const route='kawsay.verification.'+randomUUID(),queue=await ch.assertQueue('',{exclusive:true,autoDelete:true});await ch.bindQueue(queue.queue,'booking.events',route);
  await new Promise((resolve,reject)=>ch.publish('booking.events',route,Buffer.from('{"verification":true}'),{persistent:true,mandatory:true},e=>e?reject(e):resolve()));
  const message=await ch.get(queue.queue,{noAck:false});if(!message||message.content.toString()!=='{"verification":true}')throw Error('Entrega no confirmada');ch.ack(message);await ch.deleteQueue(queue.queue);await ch.close();
  console.log('OK CloudAMQP real: TLS, exchange durable, publisher confirm y consumo privado. No se publicó stock ni PII.');
 }finally{await connection?.close();}
})().catch(e=>{const category=['ACCESS_REFUSED','ENOTFOUND','ETIMEDOUT','ECONNREFUSED','ECONNRESET','certificate','timeout','403'].find(c=>String(e.message).includes(c))||e.code||e.name;console.error('No se pudo verificar CloudAMQP ('+category+'); revisar conectividad y credenciales fuera del chat.');process.exitCode=1;});
