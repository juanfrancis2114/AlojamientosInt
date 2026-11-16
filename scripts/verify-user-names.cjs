require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const base = 'https://booking-prototipo-alojamientos.vercel.app';
async function api(path, body, token, method = body ? 'POST' : 'GET') {
  const r = await fetch(base + '/api/v1/' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
  return { status: r.status, data: await r.json() };
}
(async () => {
  const login = await api('auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  assert.equal(login.status, 201);
  const token = login.data.access_token;
  const users = await api('admin/erp/usuarios', undefined, token);
  const matches = users.data.filter(u => /jakdjakd123|juan123/i.test(u.nombre));
  console.log('Usuario de la captura:', JSON.stringify(matches.map(u => ({ nombre: u.nombre, fecha_creacion: u.fecha_creacion }))));
  for (const name of ['JAKDJAKD123', 'Juan123', '123456', 'Ana!']) {
    const result = await api('auth/register', { name, email: 'rechazo-' + randomUUID() + '@prueba.local', password: randomUUID() + '!' });
    assert.equal(result.status, 400, 'Registro debe rechazar ' + name);
  }
  console.log('OK Registro en producción rechaza números y símbolos');
  const invalid = await api('admin/erp/usuarios', { nombre: 'Juan123', correo: 'rechazo-' + randomUUID() + '@prueba.local', contrasena: randomUUID() + '!', rol: 'customer', activo: true }, token);
  assert.equal(invalid.status, 400);
  console.log('OK Administración rechaza nombres con números');
  const update = await api('me/profile', { nombre: 'Juan123', telefono: '', documento: '', direccion: '' }, token, 'PATCH');
  assert.equal(update.status, 400);
  console.log('OK Perfil rechaza nombres con números');
  if (process.argv.includes('--guard')) {
    const health = await api('health');
    assert.equal(health.data.user_name_guard, true);
    console.log('OK Validación de nombres activa en PostgreSQL');
    const email = 'rechazo-antiguo-' + randomUUID() + '@prueba.local';
    const response = await fetch('https://booking-prototipo-alojamientos-m48z6z3oy.vercel.app/api/v1/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Juan123', email, password: randomUUID() + '!' }), signal: AbortSignal.timeout(30000),
    });
    assert.ok(response.status >= 400, 'El despliegue antiguo tampoco debe crear Juan123');
    const after = await api('admin/erp/usuarios', undefined, token);
    assert.ok(!after.data.some(u => u.correo === email));
    console.log('OK URL antigua rechaza Juan123 sin crear la cuenta: HTTP ' + response.status);
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
