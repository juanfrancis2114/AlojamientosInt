const {chromium}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto('https://booking-prototipo-alojamientos.vercel.app/',{waitUntil:'networkidle',timeout:90000});
 await page.getByRole('button',{name:/Ver estancia/}).first().click();
 const button=page.locator('.stay-mobile-booking button');await button.waitFor({timeout:30000});
 assert.equal(await button.isVisible(),true);
 await button.click();assert.equal(await page.locator('#availability').evaluate(el=>el===document.activeElement),true);
 assert.ok(await page.locator('.gallery-counter').innerText());
 await page.screenshot({path:'artifacts/azure-microservices/frontend-public-mobile.png',fullPage:false});
 console.log('OK detalle movil: barra visible, foco a disponibilidad, galeria con contador');
}finally{await browser.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
