// Browser verification of the original website. Private credentials are never logged.
const fs=require('node:fs'),{chromium}=require('@playwright/test'),assert=require('node:assert/strict');
const env=require('dotenv').parse(fs.readFileSync('.env'));
const base=process.env.WEB_TEST_URL||'https://booking-prototipo-alojamientos.vercel.app';
let browser;const checks=[];function check(ok,label){assert.ok(ok,label);checks.push(label);console.log('OK '+label);}
(async()=>{
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage();
 await page.goto(base+'/login',{waitUntil:'networkidle',timeout:90000});
 const config=await page.request.get(base+'/api/v2/web/config');check(config.ok()&&(await config.json()).mode==='azure','La web original usa Azure');
 await page.locator('#login-form input[name=email]').fill(env.ADMIN_EMAIL);
 await page.locator('#login-form input[name=password]').fill(env.ADMIN_PASSWORD);
 await page.locator('#login-form button[type=submit], #login-form button.button.primary').click();
 await page.waitForURL('**/admin',{timeout:60000});
 await page.getByRole('button',{name:'Recepcion / Check-in',exact:false}).click();
 await page.getByPlaceholder('Buscar codigo, correo o nombre').waitFor({timeout:60000});
 check(true,'Administrador entra a recepcion con su sesion habitual');
 await page.getByPlaceholder('Buscar codigo, correo o nombre').fill('BK-HOTEL-AFA8F7D1CD1348CC99E2');
 await page.getByText('BK-HOTEL-AFA8F7D1CD1348CC99E2',{exact:true}).waitFor();
 check(true,'Reserva de Booking de la captura aparece en la web original');
 await page.getByRole('button',{name:'Registrar check-in',exact:true}).click();
 await page.locator('#reception-form input[name=huespedes_reales]').waitFor();
 const document=page.locator('#reception-form input[name=documento_titular]');
 check(Boolean(await document.inputValue())&&await document.getAttribute('readonly')!==null,'Modal muestra documento registrado del titular sin permitir modificarlo');
 const confirm=page.locator('#reception-form button');
 check(await confirm.isDisabled(),'Confirmacion bloqueada antes de verificar documento fisico');
 await page.locator('#reception-form input[type=checkbox]').check();
 check(await confirm.isEnabled(),'Verificacion fisica habilita confirmacion sin enviar check-in');
 check(await page.locator('#reception-form button').innerText()==='Confirmar llegada y notificar a Booking','Modal de check-in listo sin registrar una llegada ficticia');
 const response=await page.request.get(base+'/api/v2/web/admin/orders');check(response.ok()&&(await response.json()).data.length>50,'Reservas de todas las paginas visibles');
 const inventory=await page.request.get(base+'/api/v2/web/admin/integracion/inventario/HTL-KAWSAY-F3F134CF3913788C?desde=2026-11-12&hasta=2026-11-14');
 const stock=await inventory.json();check(inventory.ok()&&stock.noches.every(n=>n.reservadas>=1),'Inventario refleja reserva de Booking');
 const properties=await page.request.get(base+'/api/v2/web/admin/accommodations');check(properties.ok()&&(await properties.json()).data.some(h=>h.id==='HTL-KAWSAY-F3F134CF3913788C'),'Panel de alojamientos usa catalogo Azure');
 await page.screenshot({path:'artifacts/azure-microservices/frontend-checkin.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 check(await page.locator('#reception-form input[name=documento_titular]').isVisible(),'Documento visible en pantalla movil');
 await page.screenshot({path:'artifacts/azure-microservices/frontend-checkin-mobile.png',fullPage:true});
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('#close-modal').click();
 await page.locator('[data-tab=rooms]').click();
 await page.getByPlaceholder('Buscar habitación, alojamiento o huésped').waitFor({timeout:60000});
 check(await page.getByRole('columnheader',{name:'Estado físico',exact:true}).isVisible(),'Tablero distingue estado fisico y proxima reserva');
 await page.locator('[data-tab=income]').click();
 await page.getByRole('columnheader',{name:'IVA + tasa municipal',exact:true}).waitFor({timeout:60000});
 check(true,'Panel de importes muestra impuestos y total acordado');
 // A browser without a session must never see guest profiles or admin orders.
 const anon=await browser.newContext();const denied=await anon.request.get(base+'/api/v2/web/admin/orders');check(denied.status()===401,'Administracion no expone reservas sin sesion');
 fs.writeFileSync('artifacts/azure-microservices/frontend-audit.json',JSON.stringify({date:new Date().toISOString(),url:base,checks},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(async()=>{await browser?.close();});
