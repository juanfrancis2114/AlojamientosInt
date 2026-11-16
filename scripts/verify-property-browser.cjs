const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{chromium}=require('@playwright/test');
const config=JSON.parse(fs.readFileSync('artifacts/azure-microservices/private.json'));
const origin='https://'+config.hosts.gateway,base=origin+'/api/v2';
async function api(route,body,key){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-API-Key':config.apiKey,...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});const data=await r.json();assert.ok(r.ok,route+' '+r.status+' '+(data.code||data.detail||''));return {status:r.status,body:data};}
(async()=>{let browser,reserved,property;try{
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/administracion',{waitUntil:'domcontentloaded'});
 await page.locator('#key').fill(config.apiKey);await page.locator('#login button').click();await page.locator('#login').waitFor({state:'hidden',timeout:30000});
 await page.locator('summary').click();
 const suffix=randomUUID().slice(0,6).toUpperCase(),nombre='Kawsay Prueba Booking '+suffix;
 const from=new Date(Date.now()+3*86400000).toISOString().slice(0,10),to=new Date(Date.parse(from)+2*86400000).toISOString().slice(0,10);
 for(const [name,value]of Object.entries({nombre,destino:'Cuenca',direccion:'Direccion de demostracion para integracion',descripcion:'Alojamiento ficticio creado para la prueba de Booking. No corresponde a una propiedad real.',precioPorNoche:'75.50',habitaciones:'2',adultos:'2',ninos:'0',estrellas:'3',desde:from,hasta:to}))await page.locator('#create [name="'+name+'"]').fill(value);
 const response=page.waitForResponse(r=>r.url()===base+'/alojamientos/admin/propiedades'&&r.request().method()==='POST',{timeout:45000});
 await page.locator('#publish').click();const created=await response;assert.equal(created.status(),201);property=await created.json();
 await page.locator('#message').filter({hasText:property.alojamientoId}).waitFor({timeout:30000});
 const card=page.locator('#hotels article').filter({hasText:property.alojamientoId});await card.locator('table').waitFor({timeout:30000});
 assert.ok((await card.textContent()).includes('75.50'));
 const detail=await api('/alojamientos/'+property.alojamientoId);assert.equal(detail.body.nombre,nombre);assert.equal(detail.body.precioPorNoche,'75.50');
 const inventoryPath='/alojamientos/'+property.alojamientoId+'/inventario?desde='+from+'&hasta='+to;
 assert.ok((await api(inventoryPath)).body.noches.every(n=>n.disponibles===2));
 const input={alojamientoId:property.alojamientoId,tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:from,fechaFin:to,ocupantes:{adultos:2,ninos:0}},quote=await api('/alojamientos/availability',input);
 const fixture=randomUUID().replace(/-/g,'').slice(0,9);
 const order=await api('/alojamientos/orders/create',{...input,cotizacionId:quote.body.cotizacionId,totalPagar:quote.body.precioTotalCotizado,saga_id:'property-browser-'+randomUUID(),huespedTitular:{nombreCompleto:'Auditoria Integracion',tipoDocumento:'PASAPORTE',identificacion:('PB'+fixture).toUpperCase(),email:'property-'+fixture+'@example.com',telefono:'+593991234567'}},randomUUID());reserved=order.body;
 assert.ok((await api(inventoryPath)).body.noches.every(n=>n.disponibles===1));
 const updated=page.waitForResponse(r=>r.url().includes('/alojamientos/'+property.alojamientoId+'/inventario')&&r.request().method()==='GET');await page.locator('#refresh').click();await updated;await card.locator('table').waitFor();
 const row=card.locator('tr').nth(1);await page.waitForFunction(id=>{const c=[...document.querySelectorAll('#hotels article')].find(n=>n.textContent.includes(id));return c?.querySelectorAll('tr')[1]?.children[1]?.textContent==='1';},property.alojamientoId);
 assert.equal(await row.locator('td').nth(1).textContent(),'1');
 await page.screenshot({path:'artifacts/azure-microservices/alta-alojamiento-descuento.png',fullPage:true});
 assert.equal(errors.length,0,'Errores de JavaScript: '+errors.join('; '));
 console.log('OK navegador Azure: alta web201, catalogo publico, tarifa propia, cupo inicial2, reserva201 y descuento visible a1 por noche');
 fs.writeFileSync('artifacts/azure-microservices/property-browser-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),passed:true,property,bookingCentralVisibilityVerified:false,browserErrors:errors},null,2));
}finally{
 if(reserved){await api('/alojamientos/orders/'+reserved.external_order_id+'/cancel',{solicitadoPor:'SAGA_ORCHESTRATOR'},randomUUID());console.log('Reserva de prueba cancelada; alojamiento de demostracion conservado para la prueba con Booking.');}
 await browser?.close();
}})().catch(e=>{console.error(e.message);process.exitCode=1;});
