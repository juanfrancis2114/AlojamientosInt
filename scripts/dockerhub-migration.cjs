// One private repository, nine service tags. Tokens are read locally and never printed.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const dir='artifacts/azure-microservices',file=dir+'/private.json';
const config=JSON.parse(fs.readFileSync(file)),env=require('dotenv').parse(fs.readFileSync('.env'));
const m=config.containerApps;if(!m)throw Error('Prepare Container Apps configuration first');
const user='juanfrancis2114',repo='kawsay-alojamientos';
const docker=path.join(process.env.LOCALAPPDATA,'Programs/DockerDesktop/resources/bin/docker.exe');
const services=['ms_catalog','ms_rooms','ms_inventory','ms_orders','ms_reception','ms_pricing','ms_housekeeping','ms_clients','gateway'].filter(role=>!process.env.DEPLOY_ONLY||process.env.DEPLOY_ONLY.split(',').some(s=>s===role||'ms_'+s===role));
const tag=process.env.DEPLOY_TAG||m.tag;
if(!/^[a-zA-Z0-9_.-]{1,60}$/.test(tag))throw Error('Etiqueta invalida');
async function run(args,input){await new Promise((resolve,reject)=>{const p=spawn(docker,args,{windowsHide:true,stdio:['pipe','pipe','pipe']});let error='';p.stdout.on('data',()=>{});p.stderr.on('data',d=>error+=d);p.on('error',reject);p.on('close',code=>code?reject(Error('Docker '+args[0]+' failed: '+error.split(env.DOCKERHUB_TOKEN||'unused-secret').join('[REDACTED]').replace(/https?:\/\/[^\s"']+/g,'[registry-url]').slice(-600))):resolve());p.stdin.end(input||'');});}
async function transfer(args){for(let attempt=1;attempt<=3;attempt++){try{await run(args);return;}catch(e){if(attempt===3)throw e;console.log(args[0]+' reintento '+attempt+': '+e.message);}}}
(async()=>{
 const token=env.DOCKERHUB_TOKEN;if(!token)throw Error('Guarda DOCKERHUB_TOKEN en .env; no lo envies por chat');
 if(process.argv.includes('--login-only')){await run(['login','--username',user,'--password-stdin'],token);console.log('Docker Hub: token validado, sin mostrar credenciales');return;}
 if(!process.argv.includes('--repository-confirmed')){
 const login=await fetch('https://hub.docker.com/v2/auth/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier:user,secret:token}),signal:AbortSignal.timeout(15000)});
 if(!login.ok)throw Error('Docker Hub API authentication HTTP '+login.status);
 const session=await login.json(),headers={'Content-Type':'application/json',Authorization:'Bearer '+(session.access_token||session.token)};
 let check=await fetch(`https://hub.docker.com/v2/repositories/${user}/${repo}/`,{headers,signal:AbortSignal.timeout(15000)});
 if(check.status===404){const created=await fetch(`https://hub.docker.com/v2/namespaces/${user}/repositories`,{method:'POST',headers,body:JSON.stringify({name:repo,is_private:true,description:'Kawsay: servicios de alojamientos RDA2'}),signal:AbortSignal.timeout(15000)});if(!created.ok)throw Error('Crea el repositorio PRIVADO '+m.repository+' en Docker Hub; API HTTP '+created.status);check=await fetch(`https://hub.docker.com/v2/repositories/${user}/${repo}/`,{headers});}
 if(!check.ok)throw Error('Repository check HTTP '+check.status);
 const repository=await check.json();if(repository.is_private!==true)throw Error('El repositorio debe estar configurado como privado antes de subir imagenes');
 }
 await run(['login','--username',user,'--password-stdin'],token);
 m.registryUsername=user;m.registryPassword=token;fs.writeFileSync(file,JSON.stringify(config,null,2),{mode:0o600});
 for(const role of services){
  const image=m.repository+':'+role+'-'+tag;
  await run(['tag','kawsay-local/alojamientos-'+role+':'+tag,image]);
  console.log('Subiendo '+role);
  await transfer(['push',image]);console.log('PUSH '+image);
  await transfer(['pull',image]);console.log('PULL verificado '+image);
 }
 fs.writeFileSync(dir+'/dockerhub-images-'+tag+'.json',JSON.stringify({checkedAt:new Date().toISOString(),repository:m.repository,private:true,images:services.map(role=>m.repository+':'+role+'-'+tag)},null,2));
})().catch(e=>{console.error(e.message,e.cause?.code||'');process.exitCode=1;});
