const { instant, fail } = require('./shared.cjs');
module.exports = function validateReceptionTime(order, enabled, physical, actor) {
  const test = process.env.RECEPTION_TEST_MODE === 'true' && physical &&
    actor?.roles?.some(role => ['ADMIN', 'RECEPCION'].includes(role));
  if (test) return;
  if (Date.now() < Date.parse(enabled))
    fail(422, 'CHECKIN_TIME_NOT_REACHED', 'Check-in aún no habilitado', { habilitadoDesde: enabled });
  if (Date.now() >= instant(order.checkoutFecha, '11:00').getTime())
    fail(422, 'VALIDATION_FAILED', 'La estancia finalizó');
};
