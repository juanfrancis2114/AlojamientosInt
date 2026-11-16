require('dotenv').config({ quiet: true });
const base = 'https://booking-prototipo-alojamientos.vercel.app';
async function api(path, body, token) {
  const r = await fetch(base + '/api/v1/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(path + ' HTTP ' + r.status);
  return r.json();
}
(async () => {
  const login = await api('auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  const catalog = (await api('catalog')).data;
  console.log('hotels', JSON.stringify(catalog.filter(h => h.nombre.includes('Patio de Luna')).map(h => ({ id: h.id, nombre: h.nombre }))));
  const orders = (await api('admin/orders', undefined, login.access_token));
  console.log('shape', Object.keys(orders));
  const rows = Array.isArray(orders) ? orders : orders.data;
  console.log('reservations', JSON.stringify(rows.filter(o => ['BP-41A92454', 'BP-587C40E5', 'BP-BED997F3'].includes(o.locator)), (key, value) => ['customer', 'customer_details', 'ownerId', 'propietario_id', 'email', 'user'].includes(key) ? undefined : value));
})().catch(e => { console.error(e.message); process.exitCode = 1; });
