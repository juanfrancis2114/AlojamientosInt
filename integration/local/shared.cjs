const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const YAML = require('yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const Decimal = require('decimal.js');
const root = path.resolve(__dirname, '../..');
const services = ['ms_catalog','ms_rooms','ms_inventory','ms_orders','ms_reception','ms_pricing','ms_housekeeping'];
const dataDir = path.resolve(process.env.INTEGRATION_DATA_DIR || path.join(root,'data/integration-local'));
const contract = YAML.parse(fs.readFileSync(path.join(root,'contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml'),'utf8'));
const configPath = path.join(dataDir,'credentials.json');
function configuration() {
  fs.mkdirSync(dataDir,{recursive:true});
  if (!fs.existsSync(configPath)) fs.writeFileSync(configPath,JSON.stringify({internalKey:crypto.randomBytes(32).toString('hex'),jwtSecret:crypto.randomBytes(32).toString('hex'),clientId:'booking-local',clientSecret:crypto.randomBytes(24).toString('hex'),apiKey:crypto.randomBytes(24).toString('hex')},null,2),{mode:0o600,flag:'wx'});
  return JSON.parse(fs.readFileSync(configPath,'utf8'));
}
const config = configuration();
class Problem extends Error {
  constructor(status,code,message,extra={}) { super(message); Object.assign(this,{status,code,extra}); }
}
const fail = (status,code,message,extra) => { throw new Problem(status,code,message,extra); };
const uuid = () => crypto.randomUUID();
const hash = value => crypto.createHash('sha256').update(typeof value==='string'?value:stable(value)).digest('hex');
function stable(value) { return JSON.stringify(sort(value)); }
function sort(value) { return Array.isArray(value)?value.map(sort):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,sort(value[k])])):value; }
const money = value => new Decimal(value).toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toFixed(2);
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const instant = (date,time='14:00') => new Date(`${date}T${time}:00-05:00`);
function nights(start,end,{past=false}={}) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||'')||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end)))fail(422,'VALIDATION_FAILED','Fechas inválidas');
  if(new Date(start).toISOString().slice(0,10)!==start||new Date(end).toISOString().slice(0,10)!==end)fail(422,'VALIDATION_FAILED','Fecha inexistente');
  const count=(Date.parse(end)-Date.parse(start))/86400000;
  if(count<1||count>30||(!past&&start<today()))fail(422,'VALIDATION_FAILED','Estancia de 1 a 30 noches desde hoy en Guayaquil');
  return Array.from({length:count},(_,i)=>new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10));
}
function documentValid(type,value) {
  if(type==='PASAPORTE')return /^[A-Z0-9]{6,12}$/.test(value||'');
  if(type==='RUC')return /^\d{13}$/.test(value||'');
  if(type!=='CEDULA'||!/^\d{10}$/.test(value||''))return false;
  const sum=[...value.slice(0,9)].reduce((s,n,i)=>{let v=+n*(i%2?1:2);return s+(v>9?v-9:v);},0);
  return (10-sum%10)%10===+value[9];
}
const ajv=new Ajv({strict:false,allErrors:true});addFormats(ajv);
ajv.addSchema({$id:'canonical',components:contract.components});
function propertiesOf(schema,seen=new Set()) {
  if(schema.$ref){if(seen.has(schema.$ref))return {};seen.add(schema.$ref);schema=contract.components.schemas[schema.$ref.split('/').pop()];}
  return Object.assign({},schema.properties||{},...(schema.allOf||[]).map(s=>propertiesOf(s,new Set(seen))),...(schema.oneOf||[]).map(s=>propertiesOf(s,new Set(seen))));
}
function unknownFields(schema,value) {
  if(schema.$ref)schema=contract.components.schemas[schema.$ref.split('/').pop()];
  if(Array.isArray(value)){for(const v of value)if(schema.items)unknownFields(schema.items,v);return;}
  if(!value||typeof value!=='object')return;
  const props=propertiesOf(schema);
  for(const [k,v]of Object.entries(value)){if(!props[k])fail(400,'VALIDATION_FAILED',`Campo desconocido: ${k}`);unknownFields(props[k],v);}
}
function validate(name,value) {
  const schema=contract.components.schemas[name];
  const check=ajv.getSchema(`canonical#/components/schemas/${name}`);
  if(!check(value))fail(400,'VALIDATION_FAILED','El cuerpo no cumple el contrato',{invalid_params:check.errors.slice(0,20).map(e=>({name:e.instancePath||'body',reason:e.message}))});
  unknownFields(schema,value);
}
async function openStore(service) {
  const db=new PGlite(path.join(dataDir,service));
  const exists=await db.query("SELECT to_regclass('public.schema_manifest') AS name");
  if(!exists.rows[0].name){await db.exec(fs.readFileSync(path.join(root,'docs/rda2/sql/common.sql'),'utf8'));await db.exec(fs.readFileSync(path.join(root,`docs/rda2/sql/${service}.sql`),'utf8'));}
  const q=async(sql,args=[]) => (await db.query(sql,args)).rows;
  return {db,q,async tx(fn){return db.transaction(async tx=>fn(async(sql,args=[]) => (await tx.query(sql,args)).rows));}};
}
async function rpc(service,action,input={},context={}) {
  const index=services.indexOf(service);
  const port=Number(process.env.INTEGRATION_INTERNAL_PORT||4011)+index;
  let response;
  try { response=await fetch(`http://127.0.0.1:${port}/command`,{method:'POST',headers:{'Content-Type':'application/json','X-Internal-Key':config.internalKey},body:JSON.stringify({action,input,context}),signal:AbortSignal.timeout(context.timeoutMs||2000)}); }
  catch {fail(503,'PROVIDER_DISABLED',`Servicio ${service} no disponible`);}
  const result=await response.json();if(!response.ok)throw new Problem(response.status,result.code,result.detail,result.extra);return result;
}
async function emit(q,key,version,type,payload,context={}) {
  const event=uuid();await q('INSERT INTO outbox(id,aggregate_key,aggregate_version,event_type,correlation_id,payload) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',[event,key,version,type,context.correlation||uuid(),payload]);return event;
}
const paginate=(data,query={})=>{const page=Number(query.page||1),limit=Number(query.limit||10);if(!Number.isInteger(page)||page<1||!Number.isInteger(limit)||limit<1||limit>50)fail(400,'VALIDATION_FAILED','Paginación inválida');return {metadata:{total_results:data.length,page,limit,total_pages:Math.ceil(data.length/limit),has_next:page*limit<data.length},data:data.slice((page-1)*limit,page*limit)};};
module.exports={root,services,dataDir,configPath,config,contract,Problem,fail,uuid,hash,stable,money,Decimal,today,instant,nights,documentValid,validate,openStore,rpc,emit,paginate};
