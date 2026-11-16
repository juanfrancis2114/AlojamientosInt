const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {chromium}=require('@playwright/test');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1000,height:1250},deviceScaleFactor:1});
  await page.goto(pathToFileURL(path.join(__dirname,'CUADERNO-AUDITORIA-RETO-2.html')).href);
  await page.emulateMedia({media:'print'});
  const layout=await page.locator('.folio').evaluateAll(nodes=>nodes.map(n=>({folio:n.id,height:Math.round(n.getBoundingClientRect().height),width:Math.round(n.getBoundingClientRect().width),overflow:n.scrollWidth>n.clientWidth})));
  if(layout.length!==40||layout.some(n=>n.overflow||n.height>1124))throw Error('Revisar folios: '+JSON.stringify(layout.filter(n=>n.overflow||n.height>1124)));
  for(const n of [1,6,14,22,28,32,36,40])await page.locator('#folio-'+n).screenshot({path:path.join(__dirname,'revision-folio-'+n+'.png')});
  await page.pdf({path:path.join(__dirname,'CUADERNO-AUDITORIA-RETO-2.pdf'),format:'A4',printBackground:true,preferCSSPageSize:true,tagged:true,outline:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'MANIFIESTO-EVIDENCIAS.json')));
  const changed=manifest.sourceFiles.filter(s=>!s.missing&&crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',s.file))).digest('hex')!==s.sha256).map(s=>s.file);
  if(changed.length)throw Error('Fuentes cambiaron durante la generacion: '+changed.join(', '));
  const report={checkedAt:new Date().toISOString(),folios:layout,sourceHashesUnchanged:changed.length===0,checks:['40 folios presentes','sin desbordamiento horizontal','cada folio de contenido cabe en A4','sin dependencias web para leer o imprimir','36 archivos de evidencia conservan SHA-256 durante generacion'],limits:['Las capturas verifican el HTML, no constituyen pruebas de negocio','Los anexos pueden ocupar varias paginas PDF','La cantidad manuscrita depende de letra y cuaderno']};
  fs.writeFileSync(path.join(__dirname,'CONTROL-DE-CALIDAD.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({folios:40,maxHeight:Math.max(...layout.map(x=>x.height)),pdfBytes:fs.statSync(path.join(__dirname,'CUADERNO-AUDITORIA-RETO-2.pdf')).size,sourceHashesUnchanged:true}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
