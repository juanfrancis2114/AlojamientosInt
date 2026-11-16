const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const base = 'https://booking-prototipo-alojamientos.vercel.app';
async function read(path, body) {
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Device-Fingerprint': 'release-check' },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, path);
  return response.json();
}
(async () => {
  if (process.argv.includes('--code')) {
    const response = await fetch(base, { signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 200);
    const html = await response.text();
    const asset = html.match(/src="(\/assets\/[^\"]+\.m?js)"/)?.[1];
    assert.ok(asset);
    const bundle = await (await fetch(base + asset)).text();
    assert.ok(bundle.includes('reservation-code') && bundle.includes('Código de reserva'));
    const ordersAsset = bundle.match(/Orders-[A-Za-z0-9_-]+\.mjs/)?.[0];
    assert.ok(ordersAsset);
    const ordersBundle = await (await fetch(base + '/assets/' + ordersAsset)).text();
    assert.ok(ordersBundle.includes('Código de reserva'));
    console.log('OK Código de reserva publicado en confirmación y Mis reservas');
    return;
  }
  const health = await read('/api/v1/health');
  assert.equal(health.status, 'ok');
  assert.equal(health.database, 'postgres');
  assert.equal(health.reservation_guard, true, 'Trigger de PostgreSQL activo');
  console.log('OK Web conectada a PostgreSQL');
  const catalog = (await read('/api/v1/catalog')).data;
  const hotel = catalog.find(h => h.nombre === 'Patio de Luna · Cuenca, Azuay');
  assert.ok(hotel, 'Alojamiento de la captura encontrado');
  const input = { booker: { country: 'ec', platform: 'desktop' }, checkin: '2026-10-14', checkout: '2026-10-16', guests: { number_of_adults: 2, number_of_rooms: 1, children: [] }, currency: 'USD' };
  const availability = (await read('/api/v1/availability', { ...input, accommodation: hotel.id })).data;
  assert.equal(availability.available, false, 'Las fechas de la captura deben estar bloqueadas');
  assert.equal(availability.available_rooms, 0);
  assert.equal(availability.products.length, 0);
  console.log('OK Fechas reservadas bloqueadas sin iniciar sesión');
  const search = await read('/api/v1/search', input);
  assert.ok(!search.data.some(h => h.id === hotel.id));
  console.log('OK Búsqueda excluye el alojamiento ocupado');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(base + '/login');
    await page.getByRole('button', { name: 'Registrarme', exact: true }).click();
    const name = page.locator('input[name="name"]');
    await name.fill('María123!');
    assert.equal(await name.inputValue(), 'María');
    await name.fill('a'.repeat(150));
    assert.equal((await name.inputValue()).length, 100);
    assert.ok(await page.locator('#name-help').isVisible());
    console.log('OK Formulario publicado filtra números y limita nombres a 100 caracteres');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
