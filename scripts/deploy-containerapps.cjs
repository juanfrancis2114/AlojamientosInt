// Staged migration: does not remove or stop the existing App Service deployment.
const roles=['ms_catalog','ms_rooms','ms_inventory','ms_orders','ms_reception','ms_pricing','ms_housekeeping','ms_clients','gateway'];
module.exports=async({config:c,save,az,jsonFile},phase)=>{
 const sub=c.subscription,group=c.group,region=c.region||'brazilsouth';
 c.containerApps=c.containerApps||{environment:c.app+'-consumption',tag:'2.3.0-scalezero-20261113',repository:'juanfrancis2114/kawsay-alojamientos',hosts:{}};
 const m=c.containerApps;save();
 const root=`/subscriptions/${sub}/resourceGroups/${group}/providers/Microsoft.App`;
 if(phase==='tag'){if(!/^[a-zA-Z0-9_.-]{1,60}$/.test(process.env.DEPLOY_TAG||''))throw Error('Etiqueta invalida');m.tag=process.env.DEPLOY_TAG;save();console.log('Etiqueta preparada '+m.tag);return;}
 const request=async(method,id,body)=>az(['rest','--method',method,'--url','https://management.azure.com'+id+'?api-version=2025-07-01',...(body?['--body',jsonFile('containerapps-request',body)]:[])]);
 if(phase==='catalog-routing'){
  const id=root+'/containerApps/'+c.app+'-catalog',app=await request('get',id);
  // Express currently returns 404 for the peer FQDN with internal ingress.
  // Use HTTPS ingress and retain the mandatory constant-time internal credential check.
  const ingress={...app.properties.configuration.ingress,external:true};
  await request('patch',id,{properties:{configuration:{ingress}}});
  m.externalServices=[...new Set([...(m.externalServices||[]),'ms_catalog'])];save();
  console.log('Catalogo: entrada HTTPS habilitada; comandos requieren credencial interna; replicas sin cambios');return;
 }
 if(phase==='map-status'){
  for(const role of ['ms_catalog','gateway']){
   const app=await request('get',root+'/containerApps/'+c.app+'-'+role.replace('ms_',''));
   console.log(JSON.stringify({service:role,state:app.properties.provisioningState,running:app.properties.runningStatus,image:app.properties.template.containers[0].image,ingress:app.properties.configuration.ingress,catalogUrl:app.properties.template.containers[0].env.find(e=>e.name==='MS_CATALOG_URL'),error:app.properties.provisioningError}));
  }return;
 }
 if(phase==='update-images'){
  const tag=process.env.DEPLOY_TAG,selected=(process.env.DEPLOY_ONLY||'').split(',').filter(Boolean).map(s=>s==='gateway'?s:s.startsWith('ms_')?s:'ms_'+s);
  if(!/^[a-zA-Z0-9_.-]{1,60}$/.test(tag||'')||!selected.length||selected.some(s=>!roles.includes(s)))throw Error('Servicios o etiqueta invalidos');
  m.imageTags=m.imageTags||{};
  for(const role of selected){
   const id=root+'/containerApps/'+c.app+'-'+role.replace('ms_',''),app=await request('get',id),template=app.properties.template;
   template.containers[0].image='docker.io/'+m.repository+':'+role+'-'+tag;
   await request('patch',id,{properties:{template}});m.imageTags[role]=tag;save();
   console.log('Imagen actualizada conservando secretos, conexiones y replicas: '+role+' '+tag);
  }return;
 }
 if(phase==='reception-test'){
  const tag=process.env.DEPLOY_TAG;
  if(!/^[a-zA-Z0-9_.-]{1,60}$/.test(tag||''))throw Error('Etiqueta invalida');
  const id=root+'/containerApps/'+c.app+'-reception',app=await request('get',id),template=app.properties.template;
  template.containers[0].image='docker.io/'+m.repository+':ms_reception-'+tag;
  template.containers[0].env=template.containers[0].env.filter(v=>v.name!=='RECEPTION_TEST_MODE');
  template.containers[0].env.push({name:'RECEPTION_TEST_MODE',value:'true'});
  await request('patch',id,{properties:{template}});
  await az(['webapp','config','appsettings','set','-g',group,'-n',c.app+'-reception','--settings',jsonFile('reception-test',{RECEPTION_TEST_MODE:'true'})]);
  c.receptionTestMode=true;m.imageTags={...m.imageTags,ms_reception:tag};save();
  console.log('Recepcion: modo de pruebas temporal habilitado, replicas 0..1 conservadas');return;
 }
 if(phase==='inspect'){
  for(const ns of ['Microsoft.App','Microsoft.OperationalInsights']){const p=await az(['provider','show','-n',ns,'--query','{namespace:namespace,state:registrationState}']);console.log(JSON.stringify(p));}
  console.log(JSON.stringify(await az(['resource','list','-g',group,'--query',"[?type=='Microsoft.App/managedEnvironments' || type=='Microsoft.App/containerApps'].{name:name,type:type,location:location}" ])));
  return;
 }
 if(phase==='environment'){
  await az(['provider','register','-n','Microsoft.App','--wait']);
  const env=await request('put',root+'/managedEnvironments/'+m.environment,{location:region,properties:{workloadProfiles:[{name:'Consumption',workloadProfileType:'Consumption'}]}});
  m.domain=env.properties.defaultDomain;m.environmentId=env.id;save();
  console.log(JSON.stringify({environment:m.environment,state:env.properties.provisioningState,domain:m.domain}));return;
 }
 if(phase==='deploy'){
  const env=await request('get',root+'/managedEnvironments/'+m.environment);
  if(env.properties.provisioningState!=='Succeeded')throw Error('El entorno todavia no esta listo: '+env.properties.provisioningState);
  m.domain=env.properties.defaultDomain;m.environmentId=env.id;
  for(const role of roles)m.hosts[role]=c.app+'-'+role.replace('ms_','')+(role==='gateway'?'.':'.internal.')+m.domain;save();
  for(const role of roles){
   const oldName=role==='gateway'?c.app:c.app+'-'+role.slice(3);
   const settings=await az(['webapp','config','appsettings','list','-g',group,'-n',oldName]);
   const values=Object.fromEntries(settings.filter(x=>!/^DOCKER_|^WEBSITE|^WEBSITES|^SCM_|^ENABLE_ORYX/.test(x.name)).map(x=>[x.name,x.value]));
   Object.assign(values,{HOST:'0.0.0.0',PORT:'8080',SERVICE_NAME:role,SEED_DEMO:'false',RPC_TIMEOUT_MS:'120000'});
   if(role==='ms_pricing'&&c.bookingTaxCollection)values.BOOKING_TAX_COLLECTION=c.bookingTaxCollection;
   if(role==='ms_reception')values.RECEPTION_TEST_MODE=c.receptionTestMode?'true':'false';
   for(const s of roles.filter(s=>s!=='gateway'))values[s.toUpperCase()+'_URL']='https://'+m.hosts[s];
   const secrets=[],variables=[];
   for(const [i,[name,value]]of Object.entries(values).entries()){const secret='setting-'+i;secrets.push({name:secret,value:String(value)});variables.push({name,secretRef:secret});}
   const registries=[];
   if(m.registryPassword){secrets.push({name:'dockerhub-password',value:m.registryPassword});registries.push({server:'docker.io',username:m.registryUsername,passwordSecretRef:'dockerhub-password'});}
   const body={location:region,properties:{managedEnvironmentId:m.environmentId,workloadProfileName:'Consumption',configuration:{activeRevisionsMode:'Single',secrets,registries,ingress:{external:role==='gateway'||(m.externalServices||[]).includes(role),targetPort:8080,transport:'http'}},template:{containers:[{name:role.replaceAll('_','-'),image:'docker.io/'+m.repository+':'+role+'-'+m.tag,env:variables,resources:{cpu:0.25,memory:'0.5Gi'},probes:[{type:'Startup',httpGet:{path:'/health',port:8080},initialDelaySeconds:1,periodSeconds:5,timeoutSeconds:3,failureThreshold:60},{type:'Readiness',httpGet:{path:'/health',port:8080},periodSeconds:10,timeoutSeconds:3,failureThreshold:3}]}],scale:{minReplicas:0,maxReplicas:1,cooldownPeriod:60,rules:[{name:'http-requests',http:{metadata:{concurrentRequests:'10'}}}]}}}};
   const app=await request('put',root+'/containerApps/'+c.app+'-'+role.replace('ms_',''),body);
   m.hosts[role]=app.properties.configuration.ingress.fqdn;save();
   console.log(JSON.stringify({service:role,state:app.properties.provisioningState,minReplicas:0,maxReplicas:1,image:'docker.io/'+m.repository+':'+role+'-'+m.tag}));
  }
  return;
 }
 if(phase==='recovery'){
  // A scheduled execution wakes dormant outbox workers; they keep durable retry state in PostgreSQL.
  const code=`const hosts=${JSON.stringify(m.hosts)};Promise.all(['inventory','reception','orders'].map(async s=>{const r=await fetch('https://'+hosts['ms_'+s]+'/command',{method:'POST',headers:{'Content-Type':'application/json','X-Internal-Key':process.env.INTERNAL_KEY},body:JSON.stringify({action:'health'}),signal:AbortSignal.timeout(240000)});if(!r.ok)throw Error('Wake failed '+s)})).then(()=>new Promise(r=>setTimeout(r,10000))).catch(()=>process.exit(1))`;
  const secrets=[{name:'internal-key',value:c.internalKey}],registries=[];
  if(m.registryPassword){secrets.push({name:'dockerhub-password',value:m.registryPassword});registries.push({server:'docker.io',username:m.registryUsername,passwordSecretRef:'dockerhub-password'});}
  try{
   const job=await request('put',root+'/jobs/'+c.app+'-recovery',{location:region,properties:{environmentId:m.environmentId,workloadProfileName:'Consumption',configuration:{triggerType:'Schedule',replicaTimeout:300,replicaRetryLimit:1,secrets,registries,scheduleTriggerConfig:{cronExpression:'*/15 * * * *',parallelism:1,replicaCompletionCount:1}},template:{containers:[{name:'recovery',image:'docker.io/'+m.repository+':gateway-'+m.tag,command:['node','-e',code],env:[{name:'INTERNAL_KEY',secretRef:'internal-key'}],resources:{cpu:0.25,memory:'0.5Gi'}}]}}});
   m.recoveryMechanism='containerapps-job';save();console.log(JSON.stringify({job:job.name,state:job.properties.provisioningState,schedule:'cada 15 minutos, sin proceso permanente'}));
  }catch(error){
   if(!error.message.includes('ExpressEnvironmentResourceNotSupported'))throw error;
   await require('./containerapps-recovery.cjs')({config:c,save,az,jsonFile});
  }
  return;
 }
 if(phase==='connect'){
  // Use FQDNs returned by Azure: Express environments don't use the classic .internal label.
  const apps={};
  for(const role of roles){const app=await request('get',root+'/containerApps/'+c.app+'-'+role.replace('ms_',''));if(app.properties.provisioningState!=='Succeeded')throw Error(role+' todavia en '+app.properties.provisioningState);apps[role]=app;m.hosts[role]=app.properties.configuration.ingress.fqdn;}
  save();
  for(const role of roles){
   const template=apps[role].properties.template;
   template.containers=template.containers.map(container=>({...container,env:container.env.map(variable=>{const service=roles.find(s=>s!=='gateway'&&variable.name===s.toUpperCase()+'_URL');return service?{name:variable.name,value:'https://'+m.hosts[service]}:variable;})}));
   await request('patch',root+'/containerApps/'+c.app+'-'+role.replace('ms_',''),{properties:{template}});
   console.log('HTTPS interno configurado: '+role);
  }
  return;
 }
 if(phase==='status'){
  for(const role of roles){const app=await request('get',root+'/containerApps/'+c.app+'-'+role.replace('ms_',''));console.log(JSON.stringify({service:role,state:app.properties.provisioningState,error:app.properties.provisioningError,running:app.properties.runningStatus,revision:app.properties.latestRevisionName,readyRevision:app.properties.latestReadyRevisionName,host:app.properties.configuration.ingress.fqdn,scale:app.properties.template.scale,image:app.properties.template.containers[0].image}));}
  return;
 }
 if(phase==='diagnose'){
  for(const role of ['ms_catalog','gateway']){
   const revisions=await request('get',root+'/containerApps/'+c.app+'-'+role.replace('ms_','')+'/revisions');
   console.log(JSON.stringify({role,revisions:revisions.value?.map(r=>({name:r.name,provisioningState:r.properties.provisioningState,healthState:r.properties.healthState,error:r.properties.provisioningError,replicas:r.properties.replicas,runningState:r.properties.runningState,runningStateDetails:r.properties.runningStateDetails}))}));
  }return;
 }
 if(phase==='verify'){
  const assert=require('node:assert/strict'),results=[];
  for(const role of roles){
   const app=await request('get',root+'/containerApps/'+c.app+'-'+role.replace('ms_',''));
   assert.equal(app.properties.provisioningState,'Succeeded');
   assert.equal(app.properties.template.scale.minReplicas,0);assert.equal(app.properties.template.scale.maxReplicas,1);
   assert.equal(app.properties.configuration.ingress.external,role==='gateway'||(m.externalServices||[]).includes(role));
   assert.equal(app.properties.template.containers[0].image,'docker.io/'+m.repository+':'+role+'-'+(m.imageTags?.[role]||m.tag));
   results.push({service:role,passed:true,minReplicas:0,maxReplicas:1});
  }
  const base='https://'+m.hosts.gateway+'/api/v2';
  for(const route of ['/alojamientos/health','/alojamientos?limit=5','/alojamientos/HTL-KAWSAY-73330C559FFB73C1/habitaciones']){
   const start=Date.now(),r=await fetch(base+route,{headers:{'X-API-Key':c.apiKey},signal:AbortSignal.timeout(240000)});
   assert.equal(r.status,200,route+' HTTP '+r.status);const data=await r.json();
   if(route.endsWith('/health'))assert.equal(data.status,'HEALTHY');
   results.push({route,status:r.status,ms:Date.now()-start});
  }
  require('node:fs').writeFileSync('artifacts/azure-microservices/containerapps-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),base,results},null,2));
  console.log(JSON.stringify({base,results},null,2));return;
 }
 if(phase==='handoff'){
  const fs=require('node:fs'),base='https://'+m.hosts.gateway+'/api/v2';
  const audit=JSON.parse(fs.readFileSync('artifacts/azure-microservices/containerapps-audit.json'));
  if(audit.base!==base)throw Error('Falta verificar el nuevo gateway');
  const lines=['FICHA PRIVADA - KAWSAY ESTANCIAS','Integrante: Juan Hoyos','Codigo local: NODE_ALO_KAWSAY','Identificador registrado en Booking: NODE_ALO_KAWSAY_E_FCKP','URL Base REST: '+base,'Health: '+base+'/alojamientos/health','X-API-Key (sin cambios): '+c.apiKey,'Docker Hub privado: '+m.repository,'Contenedores: 8 microservicios y gateway; minimo0/maximo1','IMPORTANTE: actualizar URL en Booking antes de retirar App Service/ACR anteriores.'];
  fs.writeFileSync('artifacts/azure-microservices/FICHA-CONTAINERAPPS-PRIVADA.txt',lines.join('\n'),{mode:0o600});
  console.log(JSON.stringify({base,health:base+'/alojamientos/health',privateHandoff:'artifacts/azure-microservices/FICHA-CONTAINERAPPS-PRIVADA.txt',oldDeploymentRetained:true}));return;
 }
 if(phase==='recovery-check'){
  if(m.recoveryMechanism!=='logicapp')throw Error('Recuperacion no configurada con Logic Apps');
  const url='https://management.azure.com/subscriptions/'+sub+'/resourceGroups/'+group+'/providers/Microsoft.Logic/workflows/'+c.app+'-recovery';
  await az(['rest','--method','post','--url',url+'/triggers/RecoverySchedule/run?api-version=2019-05-01','--body','{}']);
  const runs=await az(['rest','--method','get','--url',url+'/runs?api-version=2019-05-01&$top=3']);
  console.log(JSON.stringify({runs:runs.value?.map(r=>({status:r.properties.status,startTime:r.properties.startTime,endTime:r.properties.endTime}))}));return;
 }
 throw Error('Fase Container Apps desconocida');
};



