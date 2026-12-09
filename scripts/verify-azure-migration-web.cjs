// Read-only smoke check: never creates reservations, guests, or inventory events.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('@playwright/test');
const env=require('dotenv').parse(fs.readFileSync('.env'));
const base='https://booking-prototipo-alojamientos.vercel.app';
let browser;
(async()=>{
 const checks=[];
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext(),page=await context.newPage();
 await page.goto(base+'/login',{waitUntil:'networkidle',timeout:90000});
 await page.locator('#login-form input[name=email]').fill(env.ADMIN_EMAIL);
 await page.locator('#login-form input[name=password]').fill(env.ADMIN_PASSWORD);
 await page.locator('#login-form button[type=submit], #login-form button.button.primary').click();
 await page.waitForURL('**/admin',{timeout:90000});
 checks.push({check:'Administrator login',passed:true});console.log('OK Acceso administrativo');
 for(const route of ['/api/v2/web/config','/api/v2/web/admin/accommodations','/api/v2/web/admin/orders']){
  const response=await context.request.get(base+route,{timeout:120000});
  assert.equal(response.status(),200,route+' HTTP '+response.status());
  const data=await response.json();
  if(route.endsWith('/config'))assert.equal(data.mode,'azure');
  else assert.ok(Array.isArray(data.data),route+' lista esperada');
  checks.push({route,status:200,count:data.data?.length});console.log('OK '+route+(data.data?' registros='+data.data.length:''));
 }
 const anonymous=await browser.newContext();
 const response=await anonymous.request.get(base+'/api/v2/web/admin/orders');
 assert.equal(response.status(),401);checks.push({check:'Anonymous orders denied',status:401});
 fs.writeFileSync('artifacts/azure-migration/web-verification.json',JSON.stringify({date:new Date().toISOString(),base,readOnly:true,checks},null,2));
 console.log('OK Reservas protegidas sin sesion; no se modificaron datos.');
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{await browser?.close();});
