// Azure deployment of the independent containers. Secrets stay in ignored artifacts.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
const dir=path.join(root,'artifacts/azure-microservices');fs.mkdirSync(dir,{recursive:true});
const file=path.join(dir,'private.json');
const roles=['catalog','rooms','inventory','orders','reception','pricing','housekeeping','clients'];
const selected=process.env.DEPLOY_ONLY?process.env.DEPLOY_ONLY.split(','):null;
const chosen=items=>selected?items.filter(n=>selected.includes(n)||selected.includes(n.replace(/^ms_/,''))):items;
const secret=()=>crypto.randomBytes(32).toString('hex');
let config=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
function save(){fs.writeFileSync(file,JSON.stringify(config,null,2),{mode:0o600});}
const python=path.join(root,'artifacts/tools/azure-cli/python.exe');
process.env.AZURE_CONFIG_DIR=config?.azureConfigDir||path.join(root,'artifacts/azure-session');process.env.AZ_INSTALLER='ZIP';
async function run(bin,args,options={}){return await new Promise((resolve,reject)=>{const p=spawn(bin,args,{cwd:root,env:process.env,windowsHide:true});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>{if(code){let msg=err;for(const value of Object.values(config||{}))if(typeof value==='string'&&value.length>=32)msg=msg.split(value).join('[REDACTED]');reject(Error(msg.slice(-6000)||'Command failed '+code));}else resolve(out.trim());});if(options.input)p.stdin.end(options.input);else p.stdin.end();});}
async function az(args){const out=await run(python,['-IBm','azure.cli',...args,'--only-show-errors','-o','json']);return out?JSON.parse(out):null;}
function jsonFile(name,value){const f=path.join(dir,name+'.json');fs.writeFileSync(f,JSON.stringify(value),{mode:0o600});return '@'+f;}
async function main(){
 const account=await az(['account','show']);
 if(!config){const suffix=crypto.createHash('sha256').update(account.id).digest('hex').slice(0,7);config={subscription:account.id,group:'rg-kawsay-estancias-alo',plan:'plan-kawsay-estancias-alo',app:'kawsay-alo-'+suffix,registry:'kawsayalo'+suffix,postgres:'kawsay-alo-pg-'+suffix,pgPassword:secret(),internalKey:secret(),apiKey:secret(),clientSecret:secret(),jwtSecret:secret(),encryptionKey:secret(),dbPasswords:Object.fromEntries(roles.map(n=>[n,secret()])),tag:'2.2.0',stockChannels:''};save();}
 if(config.subscription!==account.id)throw Error('Subscription differs from deployment configuration');
 let changed=false;for(const role of roles)if(!config.dbPasswords[role]){config.dbPasswords[role]=secret();changed=true;}
 if(changed)save();
 const phase=process.argv[2]||'status';
 if(config.sourceSubscription&&['resources','images','database','apps','restart','rollout','containerapps-deploy'].includes(phase))throw Error('Despliegue migrado: no recrear App Service, ACR ni PostgreSQL. Usar migrate-azure-subscription.cjs.');
 if(phase==='rabbitmq-settings'){
  for(const role of ['ms_inventory','gateway']){
   const name=role==='gateway'?config.app:config.app+'-inventory';
   const settings=await az(['webapp','config','appsettings','list','-g',config.group,'-n',name]);
   const values=Object.fromEntries(settings.map(s=>[s.name,s.value]));
   console.log(JSON.stringify({deployment:'App Service',service:role,channels:values.STOCK_CHANNELS,mode:values.EVENT_BUS_MODE,brokerConfigured:!!values.RABBITMQ_URL,brokerMatchesSaved:role==='ms_inventory'?values.RABBITMQ_URL===config.rabbitmqUrl:undefined}));
  }
  for(const role of ['ms_inventory','gateway']){
   const name=config.app+'-'+role.replace('ms_',''),url='https://management.azure.com/subscriptions/'+config.subscription+'/resourceGroups/'+config.group+'/providers/Microsoft.App/containerApps/'+name;
   const app=await az(['rest','--method','get','--url',url+'?api-version=2025-07-01']);
   const secrets=await az(['rest','--method','post','--url',url+'/listSecrets?api-version=2025-07-01']);
   const secretMap=Object.fromEntries(secrets.value.map(s=>[s.name,s.value]));
   const values=Object.fromEntries(app.properties.template.containers[0].env.map(e=>[e.name,e.value??secretMap[e.secretRef]]));
   console.log(JSON.stringify({deployment:'Container Apps',service:role,channels:values.STOCK_CHANNELS,mode:values.EVENT_BUS_MODE,brokerConfigured:!!values.RABBITMQ_URL,brokerMatchesSaved:role==='ms_inventory'?values.RABBITMQ_URL===config.rabbitmqUrl:undefined}));
  }
 }else if(phase==='rabbitmq-audit'){
  await require('./azure-rabbitmq-audit.cjs')({config,az});
 }else if(phase.startsWith('containerapps-')){
  await require('./deploy-containerapps.cjs')({config,save,az,jsonFile},phase.slice(14));
 }else if(phase==='regional-audit'||phase==='regional-audit-probe'){
  await require('./azure-regional-audit.cjs')({config,az},phase==='regional-audit-probe');
 }else if(phase.startsWith('supabase-')){
  await require('./migrate-microservices-supabase.cjs')({config,save,az,jsonFile},phase.slice(9));
 }else if(phase==='web-bridge'){
  config.webBridgeSecret=config.webBridgeSecret||secret();save();
  await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app,'--settings',jsonFile('gateway-web-bridge-settings',{WEB_BRIDGE_SECRET:config.webBridgeSecret})]);
  console.log('Gateway web identity configured; no secrets printed');
 }else if(phase==='resources'){
  console.log('Creating private Basic registry in brazilsouth');
  await az(['acr','create','-g',config.group,'-n',config.registry,'-l','brazilsouth','--sku','Basic','--admin-enabled','true']);
  console.log('Creating PostgreSQL16 Burstable B1ms, 32GiB; seven logical databases will share it');
  await az(['postgres','flexible-server','create','-g',config.group,'-n',config.postgres,'-l','brazilsouth','--admin-user','kawsayprovisioner','--admin-password',config.pgPassword,'--sku-name','Standard_B1ms','--tier','Burstable','--storage-size','32','--version','16','--backup-retention','7','--public-access','None','--yes']);
  console.log('Registry and PostgreSQL created. No secrets printed.');
 }else if(phase==='images'){
  const registry=await az(['acr','show','-g',config.group,'-n',config.registry]);
  const credentials=await az(['acr','credential','show','-g',config.group,'-n',config.registry]);
  config.loginServer=registry.loginServer;save();
  const dockerDir=path.join(process.env.LOCALAPPDATA,'Programs/DockerDesktop/resources/bin');process.env.PATH=dockerDir+path.delimiter+process.env.PATH;
  const docker=path.join(dockerDir,'docker.exe');
  await run(docker,['login',config.loginServer,'--username',credentials.username,'--password-stdin'],{input:credentials.passwords[0].value});
  for(const role of chosen([...roles.map(n=>'ms_'+n),'gateway'])){
   const image='alojamientos-'+role+':'+(process.env.DEPLOY_TAG||config.tag);
   console.log('Pushing private image '+role);
   await run(docker,['tag','kawsay-local/'+image,config.loginServer+'/'+image]);
   await run(docker,['push',config.loginServer+'/'+image]);
  }
  console.log('Eight private application images published');
 }else if(phase==='database'){
  const server=await az(['postgres','flexible-server','show','-g',config.group,'-n',config.postgres]);
  if(server.network.publicNetworkAccess!=='Enabled')await az(['postgres','flexible-server','update','-g',config.group,'-n',config.postgres,'--public-access','Enabled']);
  const rules=await az(['postgres','flexible-server','firewall-rule','list','-g',config.group,'--server-name',config.postgres]);
  if(!rules.some(r=>r.name==='AzureServices'))await az(['postgres','flexible-server','firewall-rule','create','-g',config.group,'--server-name',config.postgres,'--name','AzureServices','--start-ip-address','0.0.0.0','--end-ip-address','0.0.0.0']);
  const ip=(await (await fetch('https://api.ipify.org',{signal:AbortSignal.timeout(15000)})).text()).trim();
  if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))throw Error('Invalid deployment client IP');
  await az(['postgres','flexible-server','firewall-rule','create','-g',config.group,'--server-name',config.postgres,'--name','TemporaryDeploymentClient','--start-ip-address',ip,'--end-ip-address',ip]);
  const {Client}=require('pg');
  const options={host:config.postgres+'.postgres.database.azure.com',user:'kawsayprovisioner',password:config.pgPassword,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:30000};
  const admin=new Client({...options,database:'postgres'});await admin.connect();
  try{
   for(const n of chosen(roles)){
    const owner='ms_'+n+'_owner',login='ms_'+n+'_app',db='alojamientos_'+n;
    const exists=await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[owner]);
    if(!exists.rowCount)await admin.query('CREATE ROLE '+owner+' NOLOGIN');
    await admin.query('GRANT '+owner+' TO kawsayprovisioner');
    const loginExists=await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[login]);
    if(!loginExists.rowCount)await admin.query('CREATE ROLE '+login+" LOGIN PASSWORD '"+config.dbPasswords[n]+"'");
    if(!(await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[db])).rowCount)await admin.query('CREATE DATABASE '+db+' OWNER '+owner);
    await admin.query('REVOKE ALL ON DATABASE '+db+' FROM PUBLIC');await admin.query('GRANT CONNECT ON DATABASE '+db+' TO '+login);
    const client=new Client({...options,database:db});await client.connect();
    try{
     await client.query('ALTER SCHEMA public OWNER TO '+owner);
     await client.query('SET ROLE '+owner);
     if(!(await client.query("SELECT to_regclass('public.schema_manifest') AS installed")).rows[0].installed){
      await client.query(fs.readFileSync('docs/rda2/sql/common.sql','utf8'));
      await client.query(fs.readFileSync('docs/rda2/sql/ms_'+n+'.sql','utf8'));
     }
     if(!(await client.query("SELECT to_regclass('public.service_records') AS installed")).rows[0].installed)await client.query(fs.readFileSync('microservices/sql/runtime.sql','utf8'));
     if(n==='reception')await client.query(fs.readFileSync('microservices/sql/reception-checkin.sql','utf8'));
     await client.query('GRANT USAGE ON SCHEMA public TO '+login);
     await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO '+login);
     await client.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO '+login);
     console.log('Provisioned isolated database '+db);
    }finally{await client.end();}
   }
  }finally{await admin.end();await az(['postgres','flexible-server','firewall-rule','delete','-g',config.group,'--server-name',config.postgres,'--name','TemporaryDeploymentClient','--yes']);}
 }else if(phase==='apps'){
  config.hosts=config.hosts||{};
  for(const role of chosen([...roles.map(n=>'ms_'+n),'gateway'])){
   const name=role==='gateway'?config.app:config.app+'-'+role.replace('ms_','');
   console.log('Creating shared-plan web app '+role);
   const app=await az(['webapp','create','-g',config.group,'-p',config.plan,'-n',name,'--container-image-name',config.loginServer+'/alojamientos-'+role+':'+(process.env.DEPLOY_TAG||config.tag)]);
   config.hosts[role]=app.defaultHostName;save();
  }
  const credentials=await az(['acr','credential','show','-g',config.group,'-n',config.registry]);
  for(const role of chosen([...roles.map(n=>'ms_'+n),'gateway'])){
   const name=role==='gateway'?config.app:config.app+'-'+role.replace('ms_','');
   const values={NODE_ENV:'production',HOST:'0.0.0.0',PORT:'8080',WEBSITES_PORT:'8080',WEBSITES_CONTAINER_START_TIME_LIMIT:'600',SCM_DO_BUILD_DURING_DEPLOYMENT:'false',ENABLE_ORYX_BUILD:'false',TZ:'America/Guayaquil',NODE_ID:'NODE_ALO_KAWSAY',SERVICE_NAME:role,MICROS_INTERNAL_KEY:config.internalKey,SEED_DEMO:'true',DOCKER_REGISTRY_SERVER_URL:'https://'+config.loginServer,DOCKER_REGISTRY_SERVER_USERNAME:credentials.username,DOCKER_REGISTRY_SERVER_PASSWORD:credentials.passwords[0].value};
   for(const service of roles)values['MS_'+service.toUpperCase()+'_URL']='https://'+config.hosts['ms_'+service];
   if(role!=='gateway'){const n=role.slice(3);values.DATABASE_URL='postgresql://ms_'+n+'_app:'+config.dbPasswords[n]+'@'+config.postgres+'.postgres.database.azure.com:5432/alojamientos_'+n;values.DATABASE_SSL='true';}
   if(role!=='gateway'&&config.supabase?.active)Object.assign(values,require('./migrate-microservices-supabase.cjs').settings(config,role.slice(3)));
   if(role==='gateway')Object.assign(values,{API_KEY:config.apiKey,OAUTH_CLIENT_ID:'booking-kawsay',OAUTH_CLIENT_SECRET:config.clientSecret,OAUTH_JWT_SECRET:config.jwtSecret,STOCK_CHANNELS:config.stockChannels});
   if(role==='ms_reception')Object.assign(values,{RECEPTION_ENCRYPTION_KEY:config.encryptionKey,BOOKING_CHECKIN_URL_TEMPLATE:config.checkinUrlTemplate||'https://booking-core-api.azurewebsites.net/api/v2/reservas/{external_order_id}/checkin',BOOKING_CHECKIN_API_KEY:config.apiKey});
   if(role==='ms_inventory')Object.assign(values,{STOCK_CHANNELS:config.stockChannels,EVENT_BUS_MODE:'rabbitmq',BOOKING_REST_STOCK_URL:'https://booking-core-api.azurewebsites.net/api/v2/inventory/stock',BOOKING_BASE_URL:'https://booking-core-api.azurewebsites.net/api/v2',BOOKING_API_KEY:config.apiKey,...(config.rabbitmqUrl?{RABBITMQ_URL:config.rabbitmqUrl}:{})});
   console.log('Configuring private settings and Always On for '+role);
   await az(['webapp','config','appsettings','set','-g',config.group,'-n',name,'--settings',jsonFile('settings-'+role,values)]);
   await az(['webapp','config','set','-g',config.group,'-n',name,'--always-on','true','--generic-configurations',jsonFile('webconfig',{healthCheckPath:'/health',minTlsVersion:'1.2',ftpsState:'Disabled'})]);
   await az(['webapp','update','-g',config.group,'-n',name,'--https-only','true']);
  }
  console.log('Public API: https://'+config.hosts.gateway+'/api/v2');
 }else if(phase==='rollout'){
  config.imageTags=config.imageTags||{};
  for(const role of chosen([...roles.map(n=>'ms_'+n),'gateway'])){
   const name=role==='gateway'?config.app:config.app+'-'+role.slice(3),tag=process.env.DEPLOY_TAG||config.imageTags[role]||config.tag;
   await az(['webapp','config','set','-g',config.group,'-n',name,'--generic-configurations',jsonFile('rollout-'+role,{linuxFxVersion:'DOCKER|'+config.loginServer+'/alojamientos-'+role+':'+tag})]);
   config.imageTags[role]=tag;save();console.log('Updated image '+role+' '+tag);
  }
 }else if(phase==='booking-base-prices'){
  config.bookingTaxCollection='central';save();
  await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-pricing','--settings',jsonFile('booking-base-prices',{BOOKING_TAX_COLLECTION:'central'})]);
  console.log('Nuevas tarifas de Booking sin IVA ni tasa municipal en el nodo; importes historicos conservados');
 }else if(phase==='booking-v2'){
  config.checkinUrlTemplate='https://booking-core-api.azurewebsites.net/api/v2/reservas/{external_order_id}/checkin';save();
  await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-inventory','--settings',jsonFile('booking-stock-v2',{BOOKING_REST_STOCK_URL:'https://booking-core-api.azurewebsites.net/api/v2/inventory/stock',BOOKING_BASE_URL:'https://booking-core-api.azurewebsites.net/api/v2'})]);
  console.log('Booking REST integration configured exclusively on v2.');
 }else if(phase==='integration'){
  const guide=fs.readFileSync(process.argv[3]||path.join(process.env.USERPROFILE,'Downloads/GUIA SOCIOS ALOJAMIENTOS AZURE CLOUDAMQP.md'),'utf8');
  const broker=guide.match(/RABBITMQ_URL="(amqps:\/\/[^"\s]+)"/)?.[1];
  if(!broker)throw Error('Guide does not contain AMQPS configuration');
  config.rabbitmqUrl=broker;config.stockChannels='rest,rabbitmq';save();
  for(const role of ['ms_inventory','gateway']){
   const name=role==='gateway'?config.app:config.app+'-inventory';
   const values={STOCK_CHANNELS:config.stockChannels,...(role==='ms_inventory'?{RABBITMQ_URL:broker,EVENT_BUS_MODE:'rabbitmq',BOOKING_API_KEY:config.apiKey}:{})};
   await az(['webapp','config','appsettings','set','-g',config.group,'-n',name,'--settings',jsonFile('integration-'+role,values)]);
  }
  console.log('REST and RabbitMQ configured. External acknowledgement still requires verification and node registration.');
 }else if(phase==='restart'){
  for(const role of chosen([...roles.map(n=>'ms_'+n),'gateway'])){
   await az(['webapp','restart','-g',config.group,'-n',role==='gateway'?config.app:config.app+'-'+role.slice(3)]);
   console.log('Restart requested '+role);
  }
 }else if(phase==='audit'){
  process.env.API_KEY=config.apiKey;
  const base='https://'+config.hosts.gateway+'/api/v2';
  console.log(await run(process.execPath,['scripts/verify-azure.cjs',base,...(process.argv.includes('--mutations')?['--mutations']:[])]));
 }else if(phase==='handoff'){
  const base='https://'+config.hosts.gateway+'/api/v2';
  const r=await fetch(base+'/alojamientos/health',{signal:AbortSignal.timeout(30000)});
  const health=await r.json();
  fs.writeFileSync(path.join(dir,'health.json'),JSON.stringify({checkedAt:new Date().toISOString(),httpStatus:r.status,...health},null,2));
  if(r.status!==200)throw Error('Cannot produce ready handoff: health HTTP '+r.status);
  const text=['FICHA DE INTEGRACION - VERTICAL ALOJAMIENTOS (BOOKING)','','1. Identificacion del Nodo','Codigo de Nodo: NODE_ALO_KAWSAY','Nombre comercial: Kawsay Estancias','Integrantes / Equipo: PENDIENTE DE COMPLETAR POR EL EQUIPO','Correo de contacto: PENDIENTE DE COMPLETAR POR EL EQUIPO','','2. Conexion en la Nube (HTTPS)','URL Base REST: '+base,'URL de Health Check: '+base+'/alojamientos/health','X-API-Key de la tienda: '+config.apiKey,'','Documento privado: entregar solo al docente/equipo integrador; no publicar en Git.','Health observado: '+health.status+' / '+health.semaforo,'Stock REST/RabbitMQ requiere confirmar recepcion y registrar el nodo con Booking.'].join('\n');
  fs.writeFileSync(path.join(dir,'FICHA-INTEGRACION-PRIVADA.txt'),text,{mode:0o600});
  console.log('Health '+health.status+'/'+health.semaforo+'; private handoff saved without printing secrets.');
 }else if(phase==='stock-status'){
  const base='https://'+config.hosts.gateway+'/api/v2';
  for(const route of ['/alojamientos/health','/alojamientos/admin/stock/status']){
   const r=await fetch(base+route,{headers:{'X-API-Key':config.apiKey},signal:AbortSignal.timeout(15000)});console.log(route,r.status,JSON.stringify(await r.json()));
  }
 }else if(phase==='status'){
  const resources=await az(['resource','list','-g',config.group,'--query','[].{name:name,type:type,location:location}']);console.log(JSON.stringify(resources,null,2));
 }else throw Error('Unknown phase');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
