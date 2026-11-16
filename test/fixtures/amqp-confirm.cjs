// Doble de transporte SOLO para pruebas: confirma/enruta sin usar CloudAMQP real.
const fs=require('node:fs');
const {EventEmitter}=require('node:events');
const path=require.resolve('amqplib');
let failed=false;
require.cache[path]={id:path,filename:path,loaded:true,exports:{connect:async()=>{
 const connection=new EventEmitter();connection.close=async()=>{};
 connection.createConfirmChannel=async()=>{
  const channel=new EventEmitter();channel.assertExchange=async(name,type,options)=>{if(name!=='booking.events'||type!=='topic'||!options.durable)throw Error('Exchange inválido');};channel.close=async()=>{};
  channel.publish=(exchange,key,buffer,options,callback)=>{
   if(!options.persistent||!options.mandatory||!options.messageId||key!=='stock.updated')throw Error('Publicación insegura');
   if(!failed){failed=true;setImmediate(()=>callback(Error('Fallo simulado antes de confirmar')));return true;}
   fs.appendFileSync(process.env.AMQP_TEST_FILE,JSON.stringify({body:JSON.parse(buffer),id:options.messageId})+'\n');setImmediate(()=>callback(null));return true;
  };return channel;
 };return connection;
}}};
