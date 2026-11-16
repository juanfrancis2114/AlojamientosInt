const assert = require('node:assert/strict');
const validate = require('../microservices/runtime/reception-time.cjs');
const future = { checkoutFecha: '2099-11-17' }, expired = { checkoutFecha: '2000-11-17' };
const admin = { roles: ['ADMIN'] };
const original = process.env.RECEPTION_TEST_MODE;
try {
  process.env.RECEPTION_TEST_MODE = 'false';
  assert.throws(() => validate(future, '2099-11-15T19:00:00Z', true, admin));
  process.env.RECEPTION_TEST_MODE = 'true';
  assert.doesNotThrow(() => validate(future, '2099-11-15T19:00:00Z', true, admin));
  assert.doesNotThrow(() => validate(expired, '2000-11-15T19:00:00Z', true, admin));
  assert.throws(() => validate(future, '2099-11-15T19:00:00Z', false, admin));
  assert.throws(() => validate(future, '2099-11-15T19:00:00Z', true, { roles: ['SERVICE'] }));
  assert.throws(() => validate(future, '2099-11-15T19:00:00Z', true, { roles: ['CLIENTE'] }));
  console.log('OK modo temporal: recepcion fisica admin, fechas futuras/pasadas; clientes y servicio conservan restricciones');
} finally { if (original === undefined) delete process.env.RECEPTION_TEST_MODE; else process.env.RECEPTION_TEST_MODE = original; }
