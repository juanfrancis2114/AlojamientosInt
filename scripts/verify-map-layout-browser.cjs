const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium,expect}=require('@playwright/test');
const env=require('dotenv').parse(fs.readFileSync('.env'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage();
 async function coverage(){return page.locator('.address-location-map').evaluate(map=>{
  const rect=map.getBoundingClientRect(),tiles=[...map.querySelectorAll('img.leaflet-tile-loaded')].filter(t=>t.naturalWidth>0).map(t=>t.getBoundingClientRect());
  let covered=0,total=0;
  for(let x=0;x<10;x++)for(let y=0;y<5;y++){total++;const px=rect.left+(x+.5)*rect.width/10,py=rect.top+(y+.5)*rect.height/5;if(tiles.some(t=>px>=t.left&&px<=t.right&&py>=t.top&&py<=t.bottom))covered++;}
  return {width:rect.width,height:rect.height,coverage:covered/total,tiles:tiles.length};
 });}
 async function verify(label){await page.locator('.address-location-map').scrollIntoViewIfNeeded();await expect.poll(async()=>(await coverage()).coverage,{timeout:30000,message:label}).toBeGreaterThan(.95);const state=await coverage();assert.ok(state.width>200);console.log(JSON.stringify({label,...state}));}
 try{
  await page.goto('https://booking-prototipo-alojamientos.vercel.app/login',{waitUntil:'networkidle',timeout:90000});
  await page.locator('#login-form input[name=email]').fill(env.ADMIN_EMAIL);await page.locator('#login-form input[name=password]').fill(env.ADMIN_PASSWORD);await page.locator('#login-form button.button.primary').click();await page.waitForURL('**/admin',{timeout:90000});
  await page.locator('[data-tab=properties]').click();await page.locator('[data-edit]').first().waitFor({timeout:90000});
  await page.locator('[data-edit]').first().click();await verify('primera apertura');
  await page.locator('#close-modal').click();await page.locator('[data-edit]').first().click();await verify('reapertura con componente cargado');
  await page.setViewportSize({width:390,height:844});await verify('redimensionar a movil');
  await page.setViewportSize({width:1280,height:900});await verify('volver a escritorio');
  await page.locator('.address-location-map').screenshot({path:'artifacts/azure-microservices/map-layout-fixed.png'});
  console.log('OK teselas cubren el mapa al abrir, reabrir y redimensionar; no se modificaron alojamientos');
 }catch(e){await page.screenshot({path:'artifacts/azure-microservices/map-layout-error.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
