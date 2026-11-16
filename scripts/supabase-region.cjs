const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const env=require('dotenv').parse(fs.readFileSync('.env'));
const token=env.SUPABASE_ACCESS_TOKEN||process.env.SUPABASE_ACCESS_TOKEN;
const {Client}=require('pg');
const roles=['catalog','rooms','inventory','orders','reception','pricing','housekeeping','clients'];
const ident=s=>'"'+s.replace(/"/g,'""')+'"';
const options=(url,ca)=>({connectionString:url,ssl:{rejectUnauthorized:true,...(ca?{ca:ca.replace(/\\n/g,'\n')}:{})},connectionTimeoutMillis:20000});
async function connect(url,ca){const c=new Client(options(url,ca));await c.connect();return c;}
function rowHash(rows){return crypto.createHash('sha256').update(JSON.stringify(rows.map(r=>JSON.stringify(Object.fromEntries(Object.entries(r).sort(([a],[b])=>a.localeCompare(b))))).sort())).digest('hex');}
async function copyService(source,destination,n){
 const schema='ms_'+n;assert.ok(roles.includes(n));
 await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await source.query('SET LOCAL search_path TO '+ident(schema)+',pg_catalog');
 const names=(await source.query('SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename',[schema])).rows.map(r=>r.tablename);assert.ok(names.length>=7);
 const tables={};for(const name of names)tables[name]=(await source.query('SELECT row_to_json(t) AS row FROM '+ident(schema)+'.'+ident(name)+' t')).rows.map(r=>r.row);
 const dependencies=(await source.query("SELECT cl.relname AS child,pa.relname AS parent FROM pg_constraint co JOIN pg_class cl ON cl.oid=co.conrelid JOIN pg_class pa ON pa.oid=co.confrelid WHERE co.contype='f' AND cl.relnamespace=$1::regnamespace",[schema])).rows;
 const ordered=[];while(ordered.length<names.length){const available=names.filter(t=>!ordered.includes(t)&&dependencies.filter(d=>d.child===t&&d.parent!==t).every(d=>ordered.includes(d.parent)));if(!available.length)throw Error('Cyclic dependencies in '+schema);ordered.push(...available);}
 fs.writeFileSync('artifacts/azure-microservices/regional-backup-'+n+'.json',JSON.stringify({at:new Date().toISOString(),tables}),{mode:0o600});
 await destination.query('BEGIN');try{
  await destination.query('SET LOCAL search_path TO '+ident(schema)+',pg_catalog');
  await destination.query('TRUNCATE '+names.map(t=>ident(schema)+'.'+ident(t)).join(',')+' CASCADE');
  for(const name of ordered)for(let i=0;i<tables[name].length;i+=100)await destination.query('INSERT INTO '+ident(schema)+'.'+ident(name)+' SELECT * FROM json_populate_recordset(NULL::'+ident(schema)+'.'+ident(name)+',$1::json)',[JSON.stringify(tables[name].slice(i,i+100))]);
  for(const name of names){const actual=(await destination.query('SELECT row_to_json(t) AS row FROM '+ident(schema)+'.'+ident(name)+' t')).rows.map(r=>r.row);assert.equal(rowHash(actual),rowHash(tables[name]),'Data mismatch '+schema+'.'+name);}
  await destination.query('COMMIT');await source.query('COMMIT');
  const summary={schema,tables:names.length,rows:Object.values(tables).reduce((s,r)=>s+r.length,0),counts:Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.length]))};console.log('Copied and verified '+schema+': '+summary.rows+' rows');return summary;
 }catch(e){await destination.query('ROLLBACK');throw e;}
}
async function api(route,body){if(!token)throw Error('Falta SUPABASE_ACCESS_TOKEN');const r=await fetch('https://api.supabase.com/v1'+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(60000)});const b=await r.json();if(!r.ok)throw Error('Supabase Management '+r.status+' '+route+': '+String(b.message||b.error||'Access denied').replaceAll(token,'[REDACTED]'));return b;}
module.exports=async(helper,phase)=>{
 const {config,save}=helper;const oldRef=decodeURIComponent(new URL(env.DATABASE_URL).username).split('.').slice(1).join('.');
 if(phase==='create'){
  const old=await api('/projects/'+oldRef),org=old.organization_slug||old.organization_id;
  const organization=await api('/organizations/'+encodeURIComponent(org));
  if(organization.plan!=='free')throw Error('La organizacion no es Free; no se crea un recurso facturable automaticamente');
  config.supabase.connectionString=config.supabase.connectionString||env.DATABASE_URL;config.supabase.ca=config.supabase.ca||env.DATABASE_CA;
  if(config.supabaseRegional?.ref){console.log('Project already created: '+config.supabaseRegional.ref);return;}
  if(!config.supabaseRegional){config.supabaseRegional={name:'kawsay-alo-br-'+crypto.randomBytes(4).toString('hex'),password:crypto.randomBytes(32).toString('hex'),region:'sa-east-1',organization:org,createdAt:new Date().toISOString(),state:'INTENT'};save();}
  const intent=config.supabaseRegional;
  const all=await api('/projects'),matches=all.filter(p=>p.name===intent.name&&p.region==='sa-east-1'&&(p.organization_slug||p.organization_id)===org);
  if(matches.length>1)throw Error('Mas de un proyecto coincide con la intencion de creacion');
  const project=matches[0]||await api('/projects',{organization_slug:org,name:intent.name,db_pass:intent.password,region:'sa-east-1',plan:'free'});
  intent.ref=project.ref||project.id;intent.state=project.status;save();console.log('Created/located Free project '+intent.ref+' in '+project.region);return;
 }
 const regional=config.supabaseRegional;if(!regional?.ref)throw Error('Crear primero el proyecto regional');
 if(phase==='status'){
  const project=await api('/projects/'+regional.ref);assert.equal(project.region,'sa-east-1');regional.state=project.status;save();console.log('Project '+regional.ref+': '+project.status+' / '+project.region);
  if(project.status!=='ACTIVE_HEALTHY')return;
  const pools=await api('/projects/'+regional.ref+'/config/database/pooler');const pool=pools.find(p=>p.pool_mode==='transaction'&&p.database_type==='PRIMARY')||pools.find(p=>p.pool_mode==='transaction');if(!pool)throw Error('Pool de transacciones aun no disponible');
  const u=new URL(pool.connection_string||pool.connectionString);if(!['postgres:','postgresql:'].includes(u.protocol)||!u.hostname.endsWith('.pooler.supabase.com'))throw Error('Destino de pool no valido');u.username='postgres.'+regional.ref;u.password=regional.password;u.port='6543';u.search='';regional.connectionString=u.href;regional.ca=env.SUPABASE_MICROS_DATABASE_CA||env.DATABASE_CA;save();console.log('Private regional connection saved; credentials not printed');return;
 }
 if(phase==='prepare'){
  if(!regional.connectionString)throw Error('Esperar a que el proyecto este listo y obtener su conexion');
  const targetConfig={...config,supabase:{roles:regional.roles||{}}};
  await require('./migrate-microservices-supabase.cjs').withTarget({...helper,config:targetConfig,save:()=>{regional.roles=targetConfig.supabase.roles;regional.prepared=!!targetConfig.supabase.prepared;save();}},'prepare',regional.connectionString,regional.ca);
  const p=await connect(regional.connectionString,regional.ca);try{for(const n of roles)await p.query('ALTER ROLE '+ident(regional.roles[n].login)+' SET search_path TO '+ident('ms_'+n)+',pg_catalog');await p.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename=ANY($1::text[]) AND pid<>pg_backend_pid()',[roles.map(n=>regional.roles[n].login)]);}finally{await p.end();}
  const targetProfile={supabase:{connectionString:regional.connectionString,ca:regional.ca,roles:regional.roles,roleDefaults:true}};
  for(const n of roles){const settings=require('./migrate-microservices-supabase.cjs').settings(targetProfile,n),p=await connect(settings.DATABASE_URL,settings.DATABASE_CA);try{assert.equal((await p.query('SELECT current_schema() AS name')).rows[0].name,'ms_'+n);}finally{await p.end();}}
  regional.roleDefaults=true;save();console.log('Regional schemas and private logins verified');return;
 }
 if(phase==='copy'){
  if(!regional.prepared||!regional.roleDefaults)throw Error('Prepare regional schemas and roles first');
  if(regional.active)throw Error('Regional database is already active; never replace live data with an older snapshot');
  const {az,jsonFile}=helper,stopped=[],sources={};
  for(const n of roles){const settings=await az(['webapp','config','appsettings','list','-g',config.group,'-n',config.app+'-'+n]);sources[n]=Object.fromEntries(settings.filter(s=>['DATABASE_URL','DATABASE_SSL','DATABASE_CA','DATABASE_SCHEMA','DATABASE_SCHEMA_MODE','SEED_DEMO'].includes(s.name)).map(s=>[s.name,s.value]));const u=new URL(sources[n].DATABASE_URL);assert.ok(!decodeURIComponent(u.username).endsWith('.'+regional.ref),'Source already points to target');assert.equal(sources[n].DATABASE_SCHEMA,'ms_'+n);}
  regional.rollbackSettings=sources;save();
  try{
   for(const app of [config.app,...roles.map(n=>config.app+'-'+n)]){await az(['webapp','stop','-g',config.group,'-n',app]);stopped.push(app);console.log('Paused '+app);}
   const destination=await connect(regional.connectionString,regional.ca),summary=[];
   try{for(const n of roles){const source=await connect(sources[n].DATABASE_URL,sources[n].DATABASE_CA);try{summary.push(await copyService(source,destination,n));}finally{await source.end();}}}finally{await destination.end();}
   const targetProfile={supabase:{connectionString:regional.connectionString,ca:regional.ca,roles:regional.roles,roleDefaults:true}};
   for(const n of roles){await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-'+n,'--settings',jsonFile('regional-db-'+n,require('./migrate-microservices-supabase.cjs').settings(targetProfile,n))]);console.log('Configured Sao Paulo '+n);}
   config.supabaseHistory=config.supabaseHistory||[];config.supabaseHistory.push(config.supabase);
   config.supabase={...config.supabase,...targetProfile.supabase,region:'sa-east-1',projectRef:regional.ref,active:true,copiedAt:new Date().toISOString()};regional.active=true;save();
   fs.writeFileSync('artifacts/azure-microservices/regional-migration-report.json',JSON.stringify({at:config.supabase.copiedAt,region:'sa-east-1',project:regional.ref,exactDataVerified:true,services:summary},null,2));
  }catch(e){for(const n of roles)await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-'+n,'--settings',jsonFile('regional-rollback-'+n,sources[n])]);throw e;
  }finally{for(const app of stopped.reverse()){await az(['webapp','start','-g',config.group,'-n',app]);console.log('Started '+app);}}
  return;
 }
 throw Error('Unsupported regional phase');
};
