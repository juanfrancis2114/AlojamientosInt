const fs=require('node:fs'),{chromium}=require('@playwright/test'),assert=require('node:assert/strict');
const env=require('dotenv').parse(fs.readFileSync('.env'));
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage();await page.goto('https://booking-prototipo-alojamientos.vercel.app/login',{waitUntil:'networkidle',timeout:90000});
 await page.locator('#login-form input[name=email]').fill(env.ADMIN_EMAIL);await page.locator('#login-form input[name=password]').fill(env.ADMIN_PASSWORD);await page.locator('#login-form button.button.primary').click();await page.waitForURL('**/admin',{timeout:60000});
 await page.locator('[data-tab=properties]').click();await page.locator('[data-edit]').first().waitFor({timeout:60000});await page.locator('[data-edit]').first().click();
 await page.getByRole('button',{name:'Buscar dirección en el mapa',exact:true}).waitFor();await page.locator('.leaflet-container').waitFor();
 await page.locator('input[name=direccion]').fill('Plaza Grande');await page.locator('input[name=cityId]').fill('Quito');await Promise.all([page.waitForResponse(r=>r.url().includes('/admin/geocode'),{timeout:30000}),page.getByRole('button',{name:'Buscar dirección en el mapa',exact:true}).click()]);
 const results=page.locator('#hotel-form ul button');
 assert.ok(await results.count()>0,'Sin resultados de dirección pública');{await results.first().click();assert.notEqual(await page.locator('input[name=latitud]').inputValue(),'');assert.notEqual(await page.locator('input[name=longitud]').inputValue(),'');}
 await page.screenshot({path:'artifacts/azure-microservices/address-map.png'});console.log('OK mapa del formulario y búsqueda; sin guardar cambios en alojamientos');
 }finally{await browser.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});


