const fs=require('node:fs'),assert=require('node:assert/strict');
const env=require('dotenv').parse(fs.readFileSync('.env')),config=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
process.env.MICROS_INTERNAL_KEY=config.internalKey;process.env.OAUTH_JWT_SECRET=config.jwtSecret;process.env.OAUTH_CLIENT_SECRET=config.clientSecret;process.env.API_KEY=config.apiKey;
const {openStore,services}=require('../microservices/runtime/shared.cjs');
(async()=>{for(const service of services){const n=service.slice(3),r=config.supabase.roles[n],u=new URL(config.supabase.connectionString||env.DATABASE_URL);u.username=r.login+'.'+decodeURIComponent(u.username).split('.').slice(1).join('.');u.password=r.password;
Object.assign(process.env,{SERVICE_NAME:service,DATABASE_URL:u.href,DATABASE_SSL:'true',DATABASE_CA:config.supabase.ca||env.DATABASE_CA||'',DATABASE_SCHEMA:service,DATABASE_SCHEMA_MODE:config.supabase.roleDefaults?'role':''});
const store=await openStore(service);try{
 for(let i=0;i<3;i++){assert.equal((await store.q('SELECT current_schema() AS schema'))[0].schema,service);await store.tx(async q=>{assert.equal((await q('SELECT current_schema() AS schema'))[0].schema,service);});}
 const other=services.find(s=>s!==service);await assert.rejects(store.q('SELECT * FROM '+other+'.schema_manifest'),/permission denied/);
 console.log('OK '+service+': transaction pool, schema and cross-service isolation');
 if(service==='ms_clients'&&process.argv.includes('--data')){const rows=await store.q('SELECT client_id FROM clients WHERE email=$1',['joselyncadenach@gmail.com']);assert.equal(rows.length,1);console.log('OK guest from Booking present in Supabase with one identity');}
}finally{await store.db.close();}}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
