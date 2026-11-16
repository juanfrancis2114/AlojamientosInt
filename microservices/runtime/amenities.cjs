const { fail } = require('./shared.cjs');
module.exports = value => {
  if (!Array.isArray(value) || value.length > 30 || value.some(s => typeof s !== 'string' || !s.trim() || s.length > 80 || /[\u0000-\u001f]/.test(s))) fail(400, 'VALIDATION_FAILED', 'Servicios invalidos: hasta 30 nombres de 1 a 80 caracteres');
  return [...new Set(value.map(s => s.trim()))];
};
