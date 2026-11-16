const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url'),{chromium}=require('@playwright/test');
(async()=>{
 const stem='CUADERNO-AUDITORIA-RETO-2-POR-SEMANAS',browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1000,height:1250},deviceScaleFactor:1});
  await page.goto(pathToFileURL(path.join(__dirname,stem+'.html')).href);await page.emulateMedia({media:'print'});
  const layout=await page.locator('.folio').evaluateAll(nodes=>nodes.map(n=>({id:n.id,height:Math.round(n.getBoundingClientRect().height),horizontalOverflow:n.scrollWidth>n.clientWidth})));
  if(layout.length!==40||layout.some(f=>f.horizontalOverflow||f.height>1124))throw Error('Revisar maquetacion '+JSON.stringify(layout.filter(f=>f.horizontalOverflow||f.height>1124)));
  for(const selector of ['#s7','#folio-5','#folio-6','#folio-14','#folio-22','#folio-31','#folio-36','#folio-40'])await page.locator(selector).screenshot({path:path.join(__dirname,'semanas-revision-'+selector.slice(1)+'.png')});
  const pdfPath=path.join(__dirname,stem+(process.env.AUDIT_DIAGRAM_COPY==='true'?'-DIAGRAMA-MEJORADO':'')+'.pdf');
  await page.pdf({path:pdfPath,format:'A4',preferCSSPageSize:true,printBackground:true,tagged:true,outline:true});
  const map=JSON.parse(fs.readFileSync(path.join(__dirname,'MAPA-REORGANIZACION.json')));
  const changed=map.sourceSnapshot.filter(s=>crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',s.file))).digest('hex')!==s.sha256);
  if(changed.length)throw Error('Cambios de fuentes detectados');
  fs.writeFileSync(path.join(__dirname,'CONTROL-POR-SEMANAS.json'),JSON.stringify({folios:40,layout,sourceHashesUnchanged:true,originalDocumentsPreserved:true,review:'Control de estructura y maquetacion; no se ejecutaron pruebas de negocio'},null,2));
  console.log(JSON.stringify({folios:40,maxHeight:Math.max(...layout.map(f=>f.height)),pdf:pdfPath,pdfBytes:fs.statSync(pdfPath).size,sourceHashesUnchanged:true}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
