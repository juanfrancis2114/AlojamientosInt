const assert=require('node:assert/strict');
const migrate=require('../scripts/deploy-containerapps.cjs');
(async()=>{
 const config={subscription:'test',group:'test',app:'kawsay-test',internalKey:'fixture-internal',hosts:{gateway:'original.example'},containerApps:{environment:'test-env',repository:'test/private',tag:'test',hosts:{},registryUsername:'test',registryPassword:'fixture-token'}};
 const files=new Map(),created=[];
 const jsonFile=(name,value)=>{files.set(name,value);return '@'+name;};
 const az=async args=>{
  if(args[0]==='webapp')return [{name:'DATABASE_URL',value:'postgresql://fixture@supabase.invalid/db'},{name:'MICROS_INTERNAL_KEY',value:'fixture-internal'},{name:'DOCKER_REGISTRY_SERVER_PASSWORD',value:'old-registry'}];
  if(args[0]==='rest'){
   const url=args[args.indexOf('--url')+1];
   if(url.includes('/managedEnvironments/'))return {id:'test-env-id',properties:{defaultDomain:'example.internal',provisioningState:'Succeeded'}};
   const body=files.get(args[args.indexOf('--body')+1].slice(1));created.push(body);
   return {name:'test',properties:{provisioningState:'Succeeded',configuration:{ingress:{fqdn:'test.example'}}}};
  }throw Error('Unexpected command');
 };
 await migrate({config,save:()=>{},az,jsonFile},'deploy');
 assert.equal(created.length,9);
 for(const app of created){
  assert.equal(app.properties.template.scale.minReplicas,0);assert.equal(app.properties.template.scale.maxReplicas,1);
  const container=app.properties.template.containers[0],secrets=app.properties.configuration.secrets;
  assert.ok(container.env.every(v=>v.secretRef&&!v.value));
  assert.equal(secrets.find(s=>s.name===container.env.find(v=>v.name==='DATABASE_URL').secretRef).value,'postgresql://fixture@supabase.invalid/db');
  assert.ok(!container.env.some(v=>v.name==='DOCKER_REGISTRY_SERVER_PASSWORD'));
  assert.equal(app.properties.configuration.registries[0].passwordSecretRef,'dockerhub-password');
  assert.equal(app.properties.configuration.ingress.external,container.name==='gateway');
 }
 assert.equal(config.hosts.gateway,'original.example');
 await migrate({config,save:()=>{},az,jsonFile},'recovery');
 const job=created.at(-1);assert.equal(job.properties.configuration.triggerType,'Schedule');assert.equal(job.properties.configuration.scheduleTriggerConfig.parallelism,1);
 console.log('OK 9 servicios con escala 0–1, secretos, bases conservadas, ingreso privado, recuperacion y despliegue anterior protegido');
})().catch(e=>{console.error(e);process.exitCode=1;});
