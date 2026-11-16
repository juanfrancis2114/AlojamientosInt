// Private backups go only into ignored artifacts. Source databases are never deleted.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {Client,types}=require('pg');types.setTypeParser(1082,s=>s);types.setTypeParser(1114,s=>s);types.setTypeParser(1184,s=>s);
const env=require('dotenv').parse(fs.readFileSync('.env'));
const roles=['catalog','rooms','inventory','orders','reception','pricing','housekeeping','clients'];
const ident=s=>'"'+s.replace(/"/g,'""')+'"';
let activeConfig,targetOverride;
const targetOptions=()=>{const ca=targetOverride?.ca??activeConfig?.supabase?.ca??env.DATABASE_CA;return {connectionString:targetOverride?.url||activeConfig?.supabase?.connectionString||env.DATABASE_URL,ssl:{rejectUnauthorized:true,...(ca?{ca:ca.replace(/\\n/g,'\n')}:{})},connectionTimeoutMillis:20000};};
async function target(){const p=new Client(targetOptions());await p.connect();return p;}
const strip=s=>s.replace(/^BEGIN;\s*$/gm,'').replace(/^COMMIT;\s*$/gm,'').replace(/^REVOKE CREATE ON SCHEMA public FROM PUBLIC;\s*$/gm,'');
async function migrate({config,save,az,jsonFile},phase){
 activeConfig=config;
 if(phase.startsWith('region-'))return require('./supabase-region.cjs')({config,save,az,jsonFile},phase.slice(7));
 if(phase==='gateway'){
  const budget=config.supabase.region==='sa-east-1'?2500:15000;
  await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app,'--settings',jsonFile('supabase-gateway-budget',{HEALTH_CACHE_MS:'1000',INTEGRATION_RPC_TIMEOUT_MS:String(budget)})]);
  config.supabase.gatewayBudget=true;config.supabase.rpcBudgetMs=budget;save();console.log('Gateway dependency health sampled every second; RPC budget '+budget+'ms.');return;
 }
 if(phase==='defaults'){
  const p=await target();try{for(const n of roles){const login=config.supabase.roles[n].login;await p.query('ALTER ROLE '+ident(login)+' SET search_path TO '+ident('ms_'+n)+',pg_catalog');}
   const names=roles.map(n=>config.supabase.roles[n].login);await p.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename=ANY($1::text[]) AND pid<>pg_backend_pid()',[names]);
  }finally{await p.end();}
  for(const n of roles){const options=targetOptions(),u=new URL(options.connectionString),r=config.supabase.roles[n];u.username=r.login+'.'+decodeURIComponent(u.username).split('.').slice(1).join('.');u.password=r.password;const p=new Client({...options,connectionString:u.href});await p.connect();try{assert.equal((await p.query('SELECT current_schema() AS schema')).rows[0].schema,'ms_'+n);await p.query('SELECT 1 FROM schema_manifest');console.log('Verified role default '+n);}finally{await p.end();}}
  for(const n of roles)await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-'+n,'--settings',jsonFile('supabase-role-default-'+n,{DATABASE_SCHEMA_MODE:'role'})]);
  config.supabase.roleDefaults=true;save();return;
 }
 if(phase==='status'){const p=await target();try{for(const n of roles){const schema='ms_'+n;const rows=(await p.query('SELECT count(*)::int AS n FROM '+ident(schema)+'.schema_manifest')).rows;console.log(schema+': manifest rows '+rows[0].n);}}finally{await p.end();}const rules=await az(['postgres','flexible-server','firewall-rule','list','-g',config.group,'--server-name',config.postgres]);console.log('Temporary source access: '+rules.some(r=>r.name==='TemporaryMigrationClient'));return;}
 if(phase==='probe'){const p=await target();try{console.log(JSON.stringify((await p.query('SELECT current_user,current_database(),rolcreaterole FROM pg_roles WHERE rolname=current_user')).rows));}finally{await p.end();}return;}
 if(phase==='prepare'){
  const p=await target();config.supabase=config.supabase||{roles:{}};
  try{for(const n of roles){const schema='ms_'+n,login='kawsay_'+schema;const password=config.supabase.roles[n]?.password||crypto.randomBytes(32).toString('hex');config.supabase.roles[n]={login,password};save();
   await p.query('BEGIN');try{
    const exists=(await p.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[login])).rowCount;
    if(!exists)await p.query('CREATE ROLE '+ident(login)+" LOGIN PASSWORD '"+password+"' NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE");
    await p.query('CREATE SCHEMA IF NOT EXISTS '+ident(schema));
    await p.query('REVOKE ALL ON SCHEMA '+ident(schema)+' FROM PUBLIC,anon,authenticated');
    await p.query('SET LOCAL search_path TO '+ident(schema)+',pg_catalog');
    const installed=(await p.query('SELECT to_regclass($1) AS name',[schema+'.schema_manifest'])).rows[0].name;
    if(!installed){for(const f of ['docs/rda2/sql/common.sql','docs/rda2/sql/'+schema+'.sql','microservices/sql/runtime.sql',...(n==='reception'?['microservices/sql/reception-checkin.sql']:[])])await p.query(strip(fs.readFileSync(f,'utf8')));}
    await p.query('GRANT USAGE ON SCHEMA '+ident(schema)+' TO '+ident(login));
    await p.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA '+ident(schema)+' TO '+ident(login));
    await p.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA '+ident(schema)+' TO '+ident(login));
    await p.query('COMMIT');console.log('Prepared isolated schema '+schema);
   }catch(e){await p.query('ROLLBACK');throw e;}
  }}finally{await p.end();}
  // Verify custom-role logins before any production service is stopped.
  for(const n of roles){const options=targetOptions(),u=new URL(options.connectionString),role=config.supabase.roles[n];u.username=role.login+'.'+decodeURIComponent(u.username).split('.').slice(1).join('.');u.password=role.password;
   const client=new Client({...options,connectionString:u.href});await client.connect();try{await client.query('BEGIN');await client.query('SET LOCAL search_path TO '+ident('ms_'+n)+',pg_catalog');await client.query('SELECT 1 FROM schema_manifest');const foreign=roles.find(r=>r!==n);assert.equal((await client.query('SELECT has_schema_privilege(current_user,$1,\'USAGE\') AS allowed',['ms_'+foreign])).rows[0].allowed,false);await client.query('ROLLBACK');console.log('Login and isolation verified '+n);}finally{await client.end();}}
  config.supabase.prepared=true;save();return;
 }
 if(phase==='copy'){
  if(!config.supabase?.prepared)throw Error('Prepare and verify Supabase first');
  if(config.supabase.active)throw Error('Supabase ya esta activo; no sobrescribir con el respaldo antiguo de Azure');
  const apps=[config.app,...roles.map(n=>config.app+'-'+n)];
  config.supabase.rollbackSettings=config.supabase.rollbackSettings||{};
  // Preserve exact settings and stop all writers before the final snapshot.
  for(const n of roles){const settings=await az(['webapp','config','appsettings','list','-g',config.group,'-n',config.app+'-'+n]);config.supabase.rollbackSettings[n]=Object.fromEntries(settings.filter(x=>['DATABASE_URL','DATABASE_SSL','DATABASE_CA','DATABASE_SCHEMA','SEED_DEMO'].includes(x.name)).map(x=>[x.name,x.value]));}save();
  const stopped=[];try{
   for(const app of apps){await az(['webapp','stop','-g',config.group,'-n',app]);stopped.push(app);console.log('Paused '+app);}
   const ip=(await(await fetch('https://api.ipify.org')).text()).trim();if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))throw Error('Invalid deployment address');
   await az(['postgres','flexible-server','firewall-rule','create','-g',config.group,'--server-name',config.postgres,'--name','TemporaryMigrationClient','--start-ip-address',ip,'--end-ip-address',ip]);
   try{const destination=await target();try{for(const n of roles){
    const source=new Client({host:config.postgres+'.postgres.database.azure.com',database:'alojamientos_'+n,user:'ms_'+n+'_app',password:config.dbPasswords[n],ssl:{rejectUnauthorized:true},connectionTimeoutMillis:20000});await source.connect();
    try{
     await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
     const names=(await source.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename),tables={};
     for(const name of names)tables[name]=(await source.query('SELECT row_to_json(t) AS row FROM '+ident(name)+' t')).rows.map(r=>r.row);
     const dependencies=(await source.query("SELECT cl.relname AS child,pa.relname AS parent FROM pg_constraint co JOIN pg_class cl ON cl.oid=co.conrelid JOIN pg_class pa ON pa.oid=co.confrelid WHERE co.contype='f' AND cl.relnamespace='public'::regnamespace")).rows;
     const ordered=[];while(ordered.length<names.length){const available=names.filter(t=>!ordered.includes(t)&&dependencies.filter(d=>d.child===t&&d.parent!==t).every(d=>ordered.includes(d.parent)));if(!available.length)throw Error('Cyclic table dependencies');ordered.push(...available);}
     const backup=path.join('artifacts/azure-microservices','supabase-migration-backup-'+n+'.json');fs.writeFileSync(backup,JSON.stringify({at:new Date().toISOString(),tables}),{mode:0o600});
     const schema='ms_'+n;assert.ok(roles.includes(n));await destination.query('BEGIN');try{
      await destination.query('SET LOCAL search_path TO '+ident(schema)+',pg_catalog');
      // Only the newly prepared, explicitly selected service schema is replaced.
      await destination.query('TRUNCATE '+names.map(t=>ident(schema)+'.'+ident(t)).join(',')+' CASCADE');
      for(const name of ordered){for(let i=0;i<tables[name].length;i+=100){const chunk=tables[name].slice(i,i+100);await destination.query('INSERT INTO '+ident(schema)+'.'+ident(name)+' SELECT * FROM json_populate_recordset(NULL::'+ident(schema)+'.'+ident(name)+',$1::json)',[JSON.stringify(chunk)]);}}
      // Verify every column of every row, including UUIDs, decimal strings and outbox state.
      for(const name of names){const actual=(await destination.query('SELECT row_to_json(t) AS row FROM '+ident(schema)+'.'+ident(name)+' t')).rows.map(r=>r.row);const norm=rows=>rows.map(r=>JSON.stringify(Object.fromEntries(Object.entries(r).sort(([a],[b])=>a.localeCompare(b))))).sort();assert.deepEqual(norm(actual),norm(tables[name]),'Exact data mismatch '+schema+'.'+name);}
      await destination.query('COMMIT');console.log('Copied and verified '+schema+': '+names.length+' tables, '+Object.values(tables).reduce((s,a)=>s+a.length,0)+' rows');
     }catch(e){await destination.query('ROLLBACK');throw e;}
     await source.query('COMMIT');
    }finally{await source.end();}
   }}finally{await destination.end();}}finally{await az(['postgres','flexible-server','firewall-rule','delete','-g',config.group,'--server-name',config.postgres,'--name','TemporaryMigrationClient','--yes']);}
   config.supabase.copied=true;config.supabase.copiedAt=new Date().toISOString();save();
   // Cutover to dedicated role credentials with per-transaction schema selection.
   for(const n of roles){const u=new URL(env.DATABASE_URL),r=config.supabase.roles[n];u.username=r.login+'.'+decodeURIComponent(u.username).split('.').slice(1).join('.');u.password=r.password;await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-'+n,'--settings',jsonFile('supabase-'+n,{DATABASE_URL:u.href,DATABASE_SSL:'true',DATABASE_CA:env.DATABASE_CA||'',DATABASE_SCHEMA:'ms_'+n,SEED_DEMO:'false'})]);console.log('Configured Supabase '+n);}
   config.supabase.active=true;save();
  }catch(e){
   // Before reopening traffic, restore all source settings if any step failed.
   for(const n of roles)if(config.supabase.rollbackSettings[n])await az(['webapp','config','appsettings','set','-g',config.group,'-n',config.app+'-'+n,'--settings',jsonFile('rollback-db-'+n,{DATABASE_SCHEMA:'public',DATABASE_CA:'',...config.supabase.rollbackSettings[n]})]);
   config.supabase.active=false;save();throw e;
  }finally{for(const app of stopped.reverse()){await az(['webapp','start','-g',config.group,'-n',app]);console.log('Started '+app);}}
  return;
 }
 throw Error('Use supabase-probe, supabase-prepare or supabase-copy');
}
module.exports=migrate;
module.exports.withTarget=async(helper,phase,url,ca)=>{const before=targetOverride,previous=activeConfig;targetOverride={url,ca};try{return await migrate(helper,phase);}finally{targetOverride=before;activeConfig=previous;}};
module.exports.settings=(config,n)=>{if(!roles.includes(n)||!config.supabase?.roles[n])throw Error('Servicio Supabase no preparado');const u=new URL(config.supabase.connectionString||env.DATABASE_URL),r=config.supabase.roles[n];u.username=r.login+'.'+decodeURIComponent(u.username).split('.').slice(1).join('.');u.password=r.password;return {DATABASE_URL:u.href,DATABASE_SSL:'true',DATABASE_CA:config.supabase.ca||env.DATABASE_CA||'',DATABASE_SCHEMA:'ms_'+n,DATABASE_SCHEMA_MODE:config.supabase.roleDefaults?'role':'',SEED_DEMO:'false'};};
