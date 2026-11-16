const fs=require('node:fs'),{chromium}=require('@playwright/test'),assert=require('node:assert/strict');
const env=require('dotenv').parse(fs.readFileSync('.env'));
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage();await page.goto('https://booking-prototipo-alojamientos.vercel.app/login',{waitUntil:'networkidle',timeout:90000});
 await page.locator('#login-form input[name=email]').fill(env.ADMIN_EMAIL);await page.locator('#login-form input[name=password]').fill(env.ADMIN_PASSWORD);await page.locator('#login-form button.button.primary').click();await page.waitForURL('**/admin',{timeout:60000});
 await page.locator('[data-tab=properties]').click();await page.locator('[data-edit]').first().waitFor({timeout:60000});await page.locator('[data-edit]').first().click();
 const pool=page.locator('input[name=amenidades][value=Piscina]');await pool.waitFor();assert.equal(await pool.isEnabled(),true);await pool.check();assert.equal(await pool.isChecked(),true);await pool.uncheck();assert.equal(await pool.isChecked(),false);
 const wifi=page.locator('input[name=amenidades][value=WiFi]');await wifi.check();assert.equal(await wifi.isChecked(),true);
 const rooms=page.locator('input[name=habitaciones]');assert.equal(await rooms.isEditable(),true);const previous=await rooms.inputValue();await rooms.fill(previous==='50'?'49':String(Number(previous)+1));assert.notEqual(await rooms.inputValue(),previous);await rooms.fill(previous);
 assert.equal(await page.locator('input[name=published]').count(),0);
 console.log('OK servicios seleccionables y cantidad de habitaciones editable; sin guardar cambios de prueba');
 await page.screenshot({path:'artifacts/azure-microservices/amenities-form.png',fullPage:false});
 // Deliberately do not submit: no production accommodation is modified.
}finally{await browser.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
