// Non-destructive subscription migration. Database rows and the old subscription are never modified.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
const sourceDir=path.join(root,'artifacts/azure-microservices'),dir=path.join(root,'artifacts/azure-migration');fs.mkdirSync(dir,{recursive:true});
const source=JSON.parse(fs.readFileSync(path.join(sourceDir,'private.json')));
const file=path.join(dir,'private.json'),phase=process.argv[2]||'prepare';
const roles=['ms_catalog','ms_rooms','ms_inventory','ms_orders','ms_reception','ms_pricing','ms_housekeeping','ms_clients','gateway'];
const subscription='2bb199a1-fedd-46ad-b365-93b08d414e42';
const suffix=crypto.createHash('sha256').update(subscription).digest('hex').slice(0,7);
let c=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
const env={...process.env,AZURE_CONFIG_DIR:path.join(root,'artifacts/azure-session-migration'),AZ_INSTALLER:'ZIP'};
const privateValues=[];
function collect(o){if(!o||typeof o!=='object')return;for(const[k,v]of Object.entries(o)){if(typeof v==='string'&&/password|secret|token|apiKey|rabbitmqUrl|connectionString/i.test(k)&&v.length>15)privateValues.push(v);else if(v&&typeof v==='object')collect(v);}}
collect(source);
function redact(text){for(const value of privateValues)text=text.split(value).join('[REDACTED]');return text.replace(/(postgres(?:ql)?:\/\/[^:]+:)[^@]+@/g,'$1[REDACTED]@');}
async function az(args){return new Promise((resolve,reject)=>{const child=spawn(path.join(root,'artifacts/tools/azure-cli/python.exe'),['-IBm','azure.cli',...args,'--only-show-errors','-o','json'],{env,windowsHide:true});let out='',err='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);child.on('error',reject);child.on('close',code=>{if(code)return reject(Error(redact(err).slice(-3500)));try{resolve(out.trim()?JSON.parse(out):null);}catch{reject(Error('Azure no devolvió JSON válido.'));}});});}
function save(){fs.writeFileSync(file,JSON.stringify(c,null,2),{mode:0o600});}
function jsonFile(name,body){const f=path.join(dir,name+'.json');fs.writeFileSync(f,JSON.stringify(body),{mode:0o600});return '@'+f;}
const armBase=()=>`https://management.azure.com/subscriptions/${subscription}/resourceGroups/${c.group}/providers/Microsoft.App`;
async function request(method,id,body){return az(['rest','--method',method,'--url',armBase()+id+'?api-version=2025-07-01',...(body?['--body',jsonFile('request',body)]:[])]);}
function settings(role){
 const values=JSON.parse(fs.readFileSync(path.join(sourceDir,'settings-'+role+'.json')));
 for(const key of Object.keys(values))if(/^(DOCKER_|WEBSITE|WEBSITES|SCM_|ENABLE_ORYX)/.test(key))delete values[key];
 Object.assign(values,{NODE_ENV:'production',HOST:'0.0.0.0',PORT:'8080',SERVICE_NAME:role,SEED_DEMO:'false',RPC_TIMEOUT_MS:'120000'});
 if(role!=='gateway')Object.assign(values,require('./migrate-microservices-supabase.cjs').settings(source,role.slice(3)));
 if(role==='gateway')Object.assign(values,{API_KEY:source.apiKey,OAUTH_CLIENT_ID:'booking-kawsay',OAUTH_CLIENT_SECRET:source.clientSecret,OAUTH_JWT_SECRET:source.jwtSecret,WEB_BRIDGE_SECRET:source.webBridgeSecret,STOCK_CHANNELS:source.stockChannels,HEALTH_CACHE_MS:'15000',INTEGRATION_RPC_TIMEOUT_MS:String(source.supabase.rpcBudgetMs||2500)});
 if(role==='ms_reception')Object.assign(values,{RECEPTION_ENCRYPTION_KEY:source.encryptionKey,BOOKING_CHECKIN_URL_TEMPLATE:source.checkinUrlTemplate||'https://booking-core-api.azurewebsites.net/api/v2/reservas/{external_order_id}/checkin',BOOKING_CHECKIN_API_KEY:source.apiKey,RECEPTION_TEST_MODE:String(!!source.receptionTestMode)});
 if(role==='ms_inventory')Object.assign(values,{STOCK_CHANNELS:source.stockChannels,EVENT_BUS_MODE:'rabbitmq',RABBITMQ_URL:source.rabbitmqUrl,BOOKING_REST_STOCK_URL:'https://booking-core-api.azurewebsites.net/api/v2/inventory/stock',BOOKING_BASE_URL:'https://booking-core-api.azurewebsites.net/api/v2',BOOKING_API_KEY:source.apiKey});
 if(role==='ms_pricing')values.BOOKING_TAX_COLLECTION=source.bookingTaxCollection||'central';
 for(const peer of roles.filter(r=>r!=='gateway'))values[peer.toUpperCase()+'_URL']='https://'+c.containerApps.hosts[peer];
 for(const[k,v]of Object.entries(values))if(v===undefined||v===null)throw Error('Falta configurar '+role+' '+k);
 return values;
}
async function databaseAudit(){
 const {Client}=require('pg'),checks=[];
 for(const role of roles.filter(r=>r!=='gateway')){
  const values=settings(role),db=new Client({connectionString:values.DATABASE_URL,ssl:{rejectUnauthorized:true,ca:values.DATABASE_CA.replace(/\\n/g,'\n')},connectionTimeoutMillis:20000});
  await db.connect();try{await db.query('BEGIN READ ONLY');const schema=values.DATABASE_SCHEMA;
   const current=(await db.query('SELECT current_schema() AS name')).rows[0].name;if(current!==schema)throw Error('El rol no apunta al esquema esperado: '+role);
   const tables={ms_catalog:'hotels',ms_rooms:'room_types',ms_inventory:'stock_nights',ms_orders:'orders',ms_reception:'stays',ms_pricing:'rate_plans',ms_housekeeping:'cleaning_tasks',ms_clients:'clients'};
   const count=(await db.query('SELECT count(*)::int AS n FROM "'+schema+'"."'+tables[role]+'"')).rows[0].n;
   checks.push({service:role,schema,rows:count});await db.query('ROLLBACK');
  }finally{await db.end();}
 }
 fs.writeFileSync(path.join(dir,'database-read-audit.json'),JSON.stringify({date:new Date().toISOString(),readOnly:true,checks},null,2));
 console.log(JSON.stringify({database:'Existing Supabase',readOnly:true,schemasVerified:checks.length,counts:checks}));
}
async function main(){
 const account=await az(['account','show']);if(account.id!==subscription||account.state!=='Enabled')throw Error('La sesión no corresponde a la nueva suscripción habilitada.');
 const sub=await az(['rest','--method','get','--url',`https://management.azure.com/subscriptions/${subscription}?api-version=2022-12-01`]);
 if(sub.state!=='Enabled'||sub.subscriptionPolicies?.spendingLimit!=='On')throw Error('Se requiere suscripción Enabled con límite de gasto activo; no activar pago por uso.');
 if(!c){
  if(!source.supabase?.active||!source.supabase.connectionString||!source.containerApps?.registryPassword)throw Error('Faltan las conexiones actuales o el acceso al registro privado.');
  c={...structuredClone(source),subscription,sourceSubscription:source.subscription,sourceApp:source.app,group:'rg-kawsay-alo-rda3',app:'kawsay-alo-'+suffix,region:'chilecentral',containerApps:{...structuredClone(source.containerApps),environment:'kawsay-alo-'+suffix+'-consumption',hosts:{},externalServices:['ms_catalog']}};
  delete c.containerApps.environmentId;delete c.containerApps.domain;delete c.containerApps.recoveryMechanism;
  fs.copyFileSync(path.join(sourceDir,'private.json'),path.join(dir,'source-private-backup.json'));save();
 }
 if(c.subscription!==subscription||c.sourceSubscription===subscription)throw Error('No se puede modificar la suscripción de origen.');
 if(phase==='prepare'){
  const assignments=await az(['policy','assignment','list','--subscription',subscription]);const constraints=assignments.flatMap(a=>Object.entries(a.parameters||{}).filter(([k])=>/locations/i.test(k)).map(([,v])=>v.value));
  if(constraints.some(v=>Array.isArray(v)&&!v.includes(c.region)))throw Error('La región seleccionada no está permitida.');
  const plan={region:c.region,resourceGroup:c.group,services:roles.map(role=>({service:role,image:`docker.io/${c.containerApps.repository}:${role}-${c.containerApps.imageTags?.[role]||c.containerApps.tag}`,minReplicas:0,maxReplicas:1,cpu:0.25,memory:'0.5Gi'})),database:'Existing Supabase, no copy',images:'Existing private Docker Hub',broker:'Existing CloudAMQP',createPostgres:false,createAppServicePlan:false,createContainerRegistry:false,spendingLimit:'On',payAsYouGo:false};
  fs.writeFileSync(path.join(dir,'migration-plan.json'),JSON.stringify(plan,null,2));console.log(JSON.stringify(plan,null,2));return;
 }
 if(phase==='database-audit'){await databaseAudit();return;}
 if(phase==='environment'){
  for(const ns of ['Microsoft.App','Microsoft.OperationalInsights']){await az(['provider','register','-n',ns,'--wait']);console.log('Proveedor habilitado: '+ns);}
  await az(['group','create','--name',c.group,'--location',c.region,'--tags','project=Kawsay','purpose=academic','migration=RDA3']);
  const result=await request('put','/managedEnvironments/'+c.containerApps.environment,{location:c.region,properties:{workloadProfiles:[{name:'Consumption',workloadProfileType:'Consumption'}]}});
  c.containerApps.environmentId=result.id;c.containerApps.domain=result.properties.defaultDomain;save();console.log(JSON.stringify({environment:result.name,state:result.properties.provisioningState,region:c.region}));return;
 }
 if(phase==='deploy'){
  const m=c.containerApps,environment=await request('get','/managedEnvironments/'+m.environment);
  if(environment.properties.provisioningState!=='Succeeded')throw Error('Entorno todavía en '+environment.properties.provisioningState);
  m.environmentId=environment.id;m.domain=environment.properties.defaultDomain;
  for(const role of roles)m.hosts[role]=c.app+'-'+role.replace('ms_','')+'.'+m.domain;save();
  const selected=process.env.MIGRATE_ONLY?process.env.MIGRATE_ONLY.split(','):roles;
  if(selected.some(r=>!roles.includes(r)))throw Error('Servicio de migración inválido.');
  for(const role of selected){
   const values=settings(role),secrets=[{name:'dockerhub-password',value:m.registryPassword}],variables=[];
   Object.entries(values).forEach(([name,value],i)=>{secrets.push({name:'setting-'+i,value:String(value)});variables.push({name,secretRef:'setting-'+i});});
   const body={location:c.region,properties:{managedEnvironmentId:m.environmentId,workloadProfileName:'Consumption',configuration:{activeRevisionsMode:'Single',secrets,registries:[{server:'docker.io',username:m.registryUsername,passwordSecretRef:'dockerhub-password'}],ingress:{external:role==='gateway'||m.externalServices.includes(role),targetPort:8080,transport:'http'}},template:{containers:[{name:role.replaceAll('_','-'),image:`docker.io/${m.repository}:${role}-${m.imageTags?.[role]||m.tag}`,env:variables,resources:{cpu:0.25,memory:'0.5Gi'},probes:[{type:'Startup',httpGet:{path:'/health',port:8080},initialDelaySeconds:1,periodSeconds:5,timeoutSeconds:3,failureThreshold:60},{type:'Readiness',httpGet:{path:'/health',port:8080},periodSeconds:10,timeoutSeconds:3,failureThreshold:3}]}],scale:{minReplicas:0,maxReplicas:1,cooldownPeriod:60,rules:[{name:'http-requests',http:{metadata:{concurrentRequests:'10'}}}]}}}};
   const app=await request('put','/containerApps/'+c.app+'-'+role.replace('ms_',''),body);m.hosts[role]=app.properties.configuration.ingress.fqdn;save();console.log(JSON.stringify({service:role,state:app.properties.provisioningState,scale:'0..1',host:m.hosts[role]}));
  }return;
 }
 if(phase==='routing'){
  // Express does not support built-in service discovery. Commands retain their
  // constant-time internal credential check when addressed through HTTPS ingress.
  for(const role of roles.filter(r=>r!=='gateway')){
   const id='/containerApps/'+c.app+'-'+role.replace('ms_','');
   const app=await request('get',id);
   await request('patch',id,{properties:{configuration:{ingress:{...app.properties.configuration.ingress,external:true}}}});
   console.log('HTTPS autenticado configurado: '+role);
  }
  c.containerApps.externalServices=roles.filter(r=>r!=='gateway');save();return;
 }
 if(phase==='service-audit'){
  const checks=await Promise.all(roles.filter(r=>r!=='gateway').map(async role=>{
   const url='https://'+c.containerApps.hosts[role]+'/command';
   const anonymous=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'health'}),signal:AbortSignal.timeout(120000)});
   if(anonymous.status!==401)throw Error('Comando sin credencial no protegido: '+role);
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Internal-Key':c.internalKey},body:JSON.stringify({action:'health'}),signal:AbortSignal.timeout(120000)});
   const data=await response.json();if(response.status!==200||data.status!=='UP')throw Error('Fallo de base de datos: '+role);
   return {role,database:'UP',anonymous:401};
  }));
  fs.writeFileSync(path.join(dir,'service-audit.json'),JSON.stringify({date:new Date().toISOString(),checks},null,2));console.log(JSON.stringify(checks));return;
 }
 if(phase==='recovery'){
  await require('./deploy-containerapps.cjs')({config:c,save,az,jsonFile},'recovery');return;
 }
 if(phase==='recovery-check'){
  await require('./deploy-containerapps.cjs')({config:c,save,az,jsonFile},'recovery-check');return;
 }
 if(phase==='status'){
  const result=await az(['resource','list','-g',c.group,'--query','[].{name:name,type:type,location:location}']);console.log(JSON.stringify(result));return;
 }
 if(phase==='environment-status'){
  const result=await request('get','/managedEnvironments/'+c.containerApps.environment);
  console.log(JSON.stringify({name:result.name,state:result.properties.provisioningState,domain:result.properties.defaultDomain,error:result.properties.deploymentErrors}));return;
 }
 if(phase==='probe'){
  for(const role of ['ms_catalog','gateway']){
   const app=await request('get','/containerApps/'+c.app+'-'+role.replace('ms_',''));
   console.log(JSON.stringify({service:role,state:app.properties.provisioningState,running:app.properties.runningStatus,ready:app.properties.latestReadyRevisionName,error:app.properties.provisioningError}));
   const response=await fetch('https://'+c.containerApps.hosts[role]+'/health',{signal:AbortSignal.timeout(45000)});const text=await response.text();console.log(JSON.stringify({service:role,http:response.status,body:text.slice(0,200)}));
  }return;
 }
 if(phase==='activate'){
  const report=JSON.parse(fs.readFileSync(path.join(dir,'verification.json')));
  const audit=JSON.parse(fs.readFileSync(path.join(dir,'service-audit.json')));
  if(report.base!=='https://'+c.containerApps.hosts.gateway+'/api/v2'||audit.checks.length!==8||audit.checks.some(x=>x.database!=='UP'||x.anonymous!==401))throw Error('Falta verificar destino y seguridad antes de activar.');
  c.azureConfigDir=env.AZURE_CONFIG_DIR;c.hosting='containerapps';c.hosts={...c.containerApps.hosts};save();
  fs.copyFileSync(file,path.join(sourceDir,'private.json'));
  console.log('Configuracion operativa activada; copia anterior conservada en azure-migration/source-private-backup.json.');return;
 }
 if(phase==='web-configure'){
  const report=JSON.parse(fs.readFileSync(path.join(dir,'verification.json'))),base='https://'+c.containerApps.hosts.gateway+'/api/v2';
  if(report.base!==base)throw Error('El destino nuevo todavía no está verificado.');
  for(const[name,value]of Object.entries({AZURE_WEB_ENABLED:'true',AZURE_GATEWAY_URL:base,AZURE_WEB_TIMEOUT_MS:'120000',AZURE_GATEWAY_API_KEY:c.apiKey,WEB_BRIDGE_SECRET:c.webBridgeSecret})){
   await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['node_modules/vercel/dist/index.js','env','add',name,'production,preview','--force','--sensitive','--yes'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','ignore','ignore']});child.on('error',reject);child.on('close',code=>code?reject(Error('No se pudo configurar '+name)):resolve());child.stdin.end(value);});console.log('Variable de servidor configurada: '+name);
  }return;
 }
 if(phase==='handoff'){
  const base='https://'+c.containerApps.hosts.gateway+'/api/v2';
  const text=['MIGRACION AZURE - FICHA PRIVADA','','URL REST nueva: '+base,'Health: '+base+'/alojamientos/health','Nodo federado: NODE_ALO_KAWSAY_E_FCKP','NODE_ID interno: NODE_ALO_KAWSAY','X-API-Key existente: '+c.apiKey,'','Coordinar con Booking el reemplazo de la URL del nodo existente. No crear un nodo duplicado.','La clave, los IDs y los datos se conservan. No publicar esta ficha en GitHub.','No se modificó la suscripción anterior.'].join('\n');
  fs.writeFileSync(path.join(dir,'FICHA-MIGRACION-PRIVADA.txt'),text,{mode:0o600});console.log('Ficha privada de migración guardada. URL: '+base);return;
 }
 if(phase==='connect'){
  const apps={};for(const role of roles){const app=await request('get','/containerApps/'+c.app+'-'+role.replace('ms_',''));apps[role]=app;c.containerApps.hosts[role]=app.properties.configuration.ingress.fqdn;}save();
  for(const role of roles){const template=apps[role].properties.template;template.containers[0].env=template.containers[0].env.map(variable=>{const peer=roles.find(p=>p!=='gateway'&&variable.name===p.toUpperCase()+'_URL');return peer?{name:variable.name,value:'https://'+c.containerApps.hosts[peer]}:variable;});await request('patch','/containerApps/'+c.app+'-'+role.replace('ms_',''),{properties:{template}});console.log('Conexiones actualizadas: '+role);}return;
 }
 if(phase==='verify'){
  const checks=[];
  for(const role of roles){const app=await request('get','/containerApps/'+c.app+'-'+role.replace('ms_',''));if(app.properties.template.scale.minReplicas!==0||app.properties.template.scale.maxReplicas!==1)throw Error('Escala incorrecta: '+role);checks.push({role,state:app.properties.provisioningState,scale:'0..1',revision:app.properties.latestReadyRevisionName});}
  const base='https://'+c.containerApps.hosts.gateway+'/api/v2';
  for(const route of ['/alojamientos/health','/alojamientos?limit=1','/alojamientos/HTL-KAWSAY-001/habitaciones']){const response=await fetch(base+route,{headers:{'X-API-Key':c.apiKey},signal:AbortSignal.timeout(120000)});const data=await response.json();if(!response.ok)throw Error('Verificación '+route+' HTTP '+response.status+' '+(data.detail||data.error||''));checks.push({route,status:response.status,health:data.status,count:data.data?.length});console.log('OK '+route);}
  fs.writeFileSync(path.join(dir,'verification.json'),JSON.stringify({date:new Date().toISOString(),base,checks},null,2));console.log('Verificación de infraestructura y lecturas completada.');return;
 }
 throw Error('Fase no reconocida: '+phase);
}
main().catch(error=>{console.error(redact(error.message));process.exitCode=1;});
