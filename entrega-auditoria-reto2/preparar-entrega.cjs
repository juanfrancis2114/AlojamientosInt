// Generates documentation only. No network, database, application or deployment mutations.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=__dirname,root=path.resolve(dir,'..');
const source=fs.readFileSync(path.join(dir,'CUADERNO-AUDITORIA-RETO-2.md'),'utf8');
const e=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function inline(text){return e(text).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/  $/,'<br>');}
function markdown(text){
 const lines=text.split('\n'),out=[];let para=[],table=[],code=null;
 const flush=()=>{if(para.length){out.push('<p>'+inline(para.join(' '))+'</p>');para=[];}if(table.length){const rows=table.filter(l=>!/^\|[\s:|-]+\|$/.test(l));out.push('<div class="table-scroll"><table>'+rows.map((r,i)=>'<tr>'+r.replace(/^\||\|$/g,'').split('|').map(cell=>`<${i?'td':'th'}>${inline(cell.trim())}</${i?'td':'th'}>`).join('')+'</tr>').join('')+'</table></div>');table=[];}};
 for(const line of lines){
  if(line.startsWith('```')){flush();if(code!==null){out.push('<pre>'+e(code.join('\n'))+'</pre>');code=null;}else code=[];continue;}
  if(code!==null){code.push(line);continue;}
  if(line.startsWith('|')){if(para.length)flush();table.push(line);continue;}
  if(!line.trim()){flush();continue;}
  if(/^#{1,3} /.test(line)){flush();const n=line.match(/^#+/)[0].length;out.push(`<h${n}>${inline(line.slice(n+1))}</h${n}>`);continue;}
  if(line==='---'){flush();continue;}
  para.push(line);
 }flush();return out.join('\n');
}
const folios=[...source.matchAll(/^## Folio (\d+) — (.+)$/gm)].map(m=>({number:+m[1],title:m[2],start:m.index}));
if(folios.length!==40)throw Error('Se esperaban 40 folios');
const annexAt=source.indexOf('# Anexo A');
const intro=source.slice(0,folios[0].start);
const sections=folios.map((f,i)=>({...f,text:source.slice(f.start,i===39?annexAt:folios[i+1].start).replace(/\n---\s*$/,'')}));
const annexes=source.slice(annexAt).split(/(?=^# Anexo [A-E] — )/m).filter(Boolean);
const words=text=>text.replace(/```[\s\S]*?```/g,' ').split(/\s+/).filter(Boolean).length;
const manifestPaths=[
 'contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml',
 '.github/workflows/ci.yml','package.json','src/main.ts',
 ...['canonical-contract.ts','canonical-router.ts','azure-web.ts','jwt-auth.ts'].map(f=>'src/modules/alojamientos/'+f),
 ...['main.cjs','gateway.cjs','shared.cjs','ms_catalog.cjs','ms_rooms.cjs','ms_inventory.cjs','ms_orders.cjs','ms_pricing.cjs','ms_clients.cjs','ms_reception.cjs','ms_housekeeping.cjs','worker.cjs','checkin-notifications.cjs','reception-time.cjs','hotel-provisioning.cjs','geocoding.cjs'].map(f=>'microservices/runtime/'+f),
 ...['microservices.cjs','canonical-integration.cjs','pricing-channel.cjs','reception-time.cjs','containerapps.cjs','gateway-health-cache.cjs'].map(f=>'test/'+f),
 ...['datos-supabase.md','precios-booking-base.md','checkin-modo-pruebas.md','migracion-containerapps-dockerhub.md','comparacion-mejoras-integracion.md','mapa-direcciones.md'].map(f=>'docs/'+f)
];
const hash=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');
const evidence=manifestPaths.map(file=>{const p=path.join(root,file);return fs.existsSync(p)?{file,sha256:hash(fs.readFileSync(p))}:{file,missing:true};});
const downloads='C:/Users/gatit/Downloads';
const inputs=['TEMAS RETO 2 INTEGRACION DE SISTEMAS.docx','practica semana 1 (1).html','practica semana 2 (1).html','web-practica (4).html','web-practica-v2 (1).html','web-practica (5).html','web-practica (1).html','web-practica (2).html','web-practica (3).html'];
const practices=inputs.map(file=>{const buffer=fs.readFileSync(path.join(downloads,file));const html=file.endsWith('.html')?buffer.toString('utf8'):'';const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();return {file,sha256:hash(buffer),title:plain(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||'Temario semanas 7 a 11'),headings:[...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map(m=>plain(m[1]))};});
const css=`@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e7ece9;color:#203c36;font:11pt/1.56 Georgia,'Times New Roman',serif}.page{width:210mm;min-height:297mm;margin:12px auto;padding:17mm 19mm 16mm;background:white;box-shadow:0 3px 18px #0002;break-after:page;position:relative}h1{font:700 24pt/1.16 Arial,sans-serif;margin:7mm 0}h2{font:700 18pt/1.25 Arial,sans-serif;margin:4mm 0 7mm}h3{font:700 13pt Arial,sans-serif}p{margin:0 0 4mm}strong{font-weight:700}code{font:9.3pt Consolas,monospace;overflow-wrap:anywhere;color:#164b6a}pre{font:9.1pt/1.5 Consolas,'Courier New',monospace;background:#f2f6f4;border:1px solid #d2dfd8;padding:4mm;white-space:pre-wrap;break-inside:avoid;color:#153c33}table{width:100%;border-collapse:collapse;font:9pt/1.45 Arial,sans-serif;margin:4mm 0}th,td{border:1px solid #cad8d1;text-align:left;padding:2.1mm;vertical-align:top;overflow-wrap:anywhere}th{background:#eaf2ed}tr{break-inside:avoid}a{color:#24594b;text-decoration:none}.eyebrow{font:700 9pt Arial,sans-serif;text-transform:uppercase;letter-spacing:1.4px;color:#647f72}.footer{font:8pt Arial,sans-serif;color:#657d71;border-top:1px solid #d6e1db;margin-top:7mm;padding-top:3mm}.index ol{columns:2;column-gap:8mm;padding-left:6mm;font:9.2pt/1.55 Arial,sans-serif}.index li{break-inside:avoid;margin-bottom:2mm}.toolbar{text-align:center;padding:16px;font:14px Arial,sans-serif}.toolbar button{border:0;border-radius:6px;padding:12px 20px;background:#194d3f;color:white;cursor:pointer}.annex{font-size:10pt}.annex h1{font-size:20pt}@media print{body{background:white}.page{margin:0;box-shadow:none}.toolbar{display:none}a{color:inherit}.page:last-child{break-after:auto}}`;
const header='<div class="eyebrow">Juan Hoyos · Kawsay Estancias · Auditoría no destructiva</div>';
const footer=n=>`<div class="footer">${n} · Corte documental: 15/11/2026 · C: código · H: histórico · L: laboratorio · P: pendiente</div>`;
const index=`<section class="page index">${header}<h1>Ruta de escritura</h1><p>40 unidades de contenido. Las fuentes, matrices y propuestas complementan los folios; no representan pruebas nuevas ni instrucciones de despliegue.</p><ol>${folios.map(f=>`<li><a href="#folio-${f.number}">${e(f.title)}</a></li>`).join('')}</ol>${footer('Índice')}</section>`;
const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cuaderno de auditoría · Juan Hoyos · Reto 2</title><style>'+css+'</style></head><body><div class="toolbar"><button onclick="window.print()">Imprimir / guardar PDF</button> · 40 folios + introducción, índice y anexos</div><section class="page">'+header+markdown(intro)+footer('Presentación')+'</section>'+index+sections.map(f=>`<section class="page folio" id="folio-${f.number}">${header}${markdown(f.text)}${footer('Folio '+String(f.number).padStart(2,'0')+'/40')}</section>`).join('')+annexes.map((s,i)=>`<section class="page annex">${header}${markdown(s)}${footer('Anexo '+String.fromCharCode(65+i))}</section>`).join('')+'</body></html>';
fs.writeFileSync(path.join(dir,'CUADERNO-AUDITORIA-RETO-2.html'),html);
fs.writeFileSync(path.join(dir,'MANIFIESTO-EVIDENCIAS.json'),JSON.stringify({reviewDate:'2026-11-15',mode:'Documental y estatica; no se ejecutaron operaciones contra produccion',sourceFiles:evidence,academicInputs:practices,statistics:{folios:40,totalWords:words(source),folioWords:sections.map(f=>({folio:f.number,words:words(f.text)})),diagrams:(source.match(/```text/g)||[]).length},limitations:['Pruebas historicas no reejecutadas','Sin certificacion del estado actual de Azure','El estado de trabajo incluye cambios no registrados en Git','No se leyeron .env ni configuraciones privadas para generar esta entrega']},null,2));
console.log(JSON.stringify({folios:40,totalWords:words(source),diagrams:(source.match(/```text/g)||[]).length,sourceFiles:evidence.length,inputs:practices.length,missing:evidence.filter(x=>x.missing)}));
