// Read-only: no guests or orders created.
const fs=require('node:fs');
const base=process.env.BOOKING_DIAGNOSTIC_BASE||'https://booking-core-api.azurewebsites.net',target=process.argv[2]||'HTL-KAWSAY-197406762019A1F0';
async function request(path,body){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Device-Fingerprint':'kawsay-catalog-diagnostic'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});return {status:r.status,body:await r.json()};}
(async()=>{
 const report={checkedAt:new Date().toISOString(),catalog:[],search:[]};
 for(let page=1;page<=10;page++){
 const r=await request('/api/v2/alojamientos?page='+page+'&limit=50'),rows=r.body.data||[];
 report.catalog.push({page,status:r.status,meta:r.body.meta,matches:rows.filter(h=>JSON.stringify(h).includes(target)),fuentes:r.body.fuentes?.filter(x=>x.nombre?.includes('Kawsay'))});
 if(r.status!==200||!rows.length||page*50>=r.body.meta?.total)break;
 }
 for(const adults of [Number(process.argv[6]||4)]){
 const body={destino:process.argv[3]||'Guayaquil',dates:{checkin:process.argv[4]||'2026-11-15',checkout:process.argv[5]||'2026-11-17'},adultos:adults,ninos:0,habitaciones:Number(process.argv[7]||2)};
 const r=await request('/api/v2/alojamientos/search',body);report.search.push({input:body,status:r.status,body:r.body});
 }
 fs.writeFileSync('artifacts/azure-microservices/booking-search-diagnostic.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({base,checkedAt:report.checkedAt,catalog:report.catalog,search:report.search.map(s=>({input:s.input,status:s.status,metadata:s.body.metadata,matches:s.body.data?.filter(h=>JSON.stringify(h).includes(target)),error:s.status===200?undefined:s.body}))},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});

