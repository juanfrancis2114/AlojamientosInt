// Runs a private AMQP proof from Azure, without publishing fictitious stock.
const fs=require('node:fs'),crypto=require('node:crypto');
module.exports=async({config,az})=>{
 const resultDir='artifacts/azure-microservices';
 const program=`const amqp=require('amqplib'),{randomUUID}=require('node:crypto');
 (async()=>{let conn;try{
  if(!process.env.RABBITMQ_URL?.startsWith('amqps://'))throw Error('AMQPS_NOT_CONFIGURED');
  conn=await amqp.connect(process.env.RABBITMQ_URL,{timeout:12000,clientProperties:{connection_name:'Kawsay Azure: prueba aislada del bus'}});conn.on('error',()=>{});
  const ch=await conn.createConfirmChannel();ch.on('error',()=>{});await ch.checkExchange('booking.events');
  const route='kawsay.verification.'+randomUUID(),queue=await ch.assertQueue('',{exclusive:true,autoDelete:true});await ch.bindQueue(queue.queue,'booking.events',route);
  await new Promise((resolve,reject)=>ch.publish('booking.events',route,Buffer.from(JSON.stringify({verification:true,node:'NODE_ALO_KAWSAY'})),{persistent:false,mandatory:true},error=>error?reject(error):resolve()));
  const message=await ch.get(queue.queue,{noAck:false});if(!message||!JSON.parse(message.content).verification)throw Error('DELIVERY_NOT_CONFIRMED');ch.ack(message);await ch.deleteQueue(queue.queue);await ch.close();
  console.log(JSON.stringify({caller:'Azure Brazil South',tls:true,exchange:'booking.events',publisherConfirm:true,privateQueueDelivery:true,temporaryQueueDeleted:true,fictitiousStockPublished:false}));
 }catch(error){const category=['AMQPS_NOT_CONFIGURED','ACCESS_REFUSED','ENOTFOUND','ETIMEDOUT','ECONNREFUSED','ECONNRESET','certificate','timeout','403','DELIVERY_NOT_CONFIRMED'].find(c=>String(error.message).includes(c))||error.code||error.name;let detail=String(error.message);const broker=process.env.RABBITMQ_URL;if(broker){detail=detail.split(broker).join('[BROKER]');try{const u=new URL(broker);for(const value of [u.password,decodeURIComponent(u.password),u.username])if(value)detail=detail.split(value).join('[REDACTED]');}catch{}}console.log(JSON.stringify({caller:'Azure Brazil South',passed:false,category,detail:detail.slice(0,400)}));process.exitCode=1;}finally{await conn?.close().catch(()=>{});}})();`;
 const bundle=await require('esbuild').build({stdin:{contents:program,resolveDir:process.cwd()},bundle:true,platform:'node',target:'node22',write:false,minify:true});
 const token=(await az(['account','get-access-token'])).accessToken;
 const scm='https://'+config.app+'-inventory.scm.azurewebsites.net',remote='kawsay-bus-audit-'+crypto.randomBytes(5).toString('hex')+'.cjs';
 const auth={Authorization:'Bearer '+token};
 const upload=await fetch(scm+'/api/vfs/tmp/'+remote,{method:'PUT',headers:{...auth,'Content-Type':'application/octet-stream','If-Match':'*'},body:bundle.outputFiles[0].contents,signal:AbortSignal.timeout(30000)});
 if(!upload.ok)throw Error('Runner upload HTTP '+upload.status);
 try{
  const response=await fetch(scm+'/api/command',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({command:'node /home/tmp/'+remote,dir:'/home/tmp'}),signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Runner HTTP '+response.status);
  const execution=await response.json(),line=String(execution.Output||'').split('\n').filter(l=>l.startsWith('{')).at(-1);
  if(!line){const text=String(execution.Output||'')+String(execution.Error||'');const category=['MODULE_NOT_FOUND','EACCES','ENOENT','not found','SyntaxError'].find(c=>text.includes(c))||'NO_JSON';throw Error('Runner did not return a safe audit result ('+category+', exit '+execution.ExitCode+')');}
  const report=JSON.parse(line);fs.writeFileSync(resultDir+'/rabbitmq-azure-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),...report},null,2));console.log(JSON.stringify(report));
  if(execution.ExitCode!==0||report.passed===false)throw Error('Broker verification failed: '+(report.category||'unknown'));
 }finally{await fetch(scm+'/api/vfs/tmp/'+remote,{method:'DELETE',headers:{...auth,'If-Match':'*'}}).catch(()=>{});}
};
