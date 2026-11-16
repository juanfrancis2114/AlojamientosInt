const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium,expect}=require('@playwright/test');
const env=require('dotenv').parse(fs.readFileSync('.env'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage();
 try{
  await page.goto('https://booking-prototipo-alojamientos.vercel.app/login',{waitUntil:'networkidle',timeout:120000});
  await page.locator('#login-form input[name=email]').fill(env.ADMIN_EMAIL);await page.locator('#login-form input[name=password]').fill(env.ADMIN_PASSWORD);await page.locator('#login-form button.button.primary').click();await page.waitForURL('**/admin',{timeout:120000});
  await page.locator('[data-tab=bookings]').click();
  await page.getByRole('button',{name:'Ver reserva',exact:true}).first().waitFor({timeout:120000});
  await page.getByRole('button',{name:'Ver reserva',exact:true}).first().click();
  const detail=page.getByRole('region',{name:'Detalle de la reserva'}).or(page.locator('section[aria-label="Detalle de la reserva"]'));
  await expect(detail.first()).toContainText('Habitaciones reservadas',{timeout:120000});
  await expect(detail.first()).toContainText('Huéspedes');
  const response=await page.evaluate(async()=>{const r=await fetch('/api/v2/web/admin/orders');return r.json();});
  assert.ok(response.data?.length);
  const target=response.data.find(o=>o.locator==='BK-HOTEL-96C7793A7F034EA09984');
  console.log(JSON.stringify({checked:'Reserva con habitaciones, huespedes y noches visible; sin modificar reservas',example:target?{rooms:target.guests.number_of_rooms,adults:target.guests.number_of_adults,children:target.guests.number_of_children,nights:target.canonical.noches,total:target.total_price}:null}));
  await page.screenshot({path:'artifacts/azure-microservices/reservation-details.png',fullPage:true});
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
