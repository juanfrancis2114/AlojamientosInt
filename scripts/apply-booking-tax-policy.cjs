const fs=require('node:fs'),assert=require('node:assert/strict'),{Client}=require('pg');
const c=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
(async()=>{const db=new Client({connectionString:c.supabase.connectionString,ssl:{rejectUnauthorized:true,ca:c.supabase.ca},connectionTimeoutMillis:20000});await db.connect();try{
 const report=[];await db.query('BEGIN');await db.query("SET LOCAL lock_timeout='5s'");await db.query("SET LOCAL statement_timeout='30s'");
 for(const [schema,table]of [['ms_pricing','quotes'],['ms_orders','orders']]){
  await db.query('SET LOCAL search_path TO '+schema+',pg_catalog');
  const before=(await db.query('SELECT count(*)::int AS rows,coalesce(sum(total),0)::text AS total FROM '+table)).rows[0];
  await db.query(fs.readFileSync('microservices/sql/central-tax-collection.sql','utf8'));
  const after=(await db.query('SELECT count(*)::int AS rows,coalesce(sum(total),0)::text AS total FROM '+table)).rows[0];assert.deepEqual(after,before);
  report.push({schema,table,historicalRowsPreserved:after.rows,amountsUnchanged:true});
 }
 await db.query('COMMIT');fs.writeFileSync('artifacts/azure-microservices/booking-tax-policy-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),report},null,2));console.log(JSON.stringify(report));
 }catch(e){await db.query('ROLLBACK');throw e;}finally{await db.end();}})().catch(e=>{console.error(e.code||e.message);process.exitCode=1;});
