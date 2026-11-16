require('dotenv').config({ quiet: true });
const { Client } = require('pg');
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true, ca: process.env.DATABASE_CA?.replace(/\\n/g, '\n') } : false, connectionTimeoutMillis: 15000 });
  await client.connect();
  try {
    await client.query(fs.readFileSync('supabase/migrations/006_bloqueo_reservas.sql', 'utf8'));
    console.log('OK Bloqueo de reservas instalado en PostgreSQL');
    await client.query('BEGIN');
    try {
      const source = await client.query("SELECT id FROM reservas WHERE localizador = 'BP-41A92454'");
      assert.equal(source.rows.length, 1);
      await client.query('SAVEPOINT prueba');
      let code;
      try {
        await client.query('UPDATE reservas SET fecha_entrada = fecha_entrada WHERE id = $1', [source.rows[0].id]);
      } catch (error) { code = error.code; }
      await client.query('ROLLBACK TO SAVEPOINT prueba');
      assert.equal(code, '23P01', 'PostgreSQL debe rechazar fechas duplicadas');
      console.log('OK PostgreSQL rechaza solapamiento real; prueba revertida');
    } finally { await client.query('ROLLBACK'); }
  } finally { await client.end(); }
})().catch(e => { console.error(e.message.replace(/postgres(?:ql)?:\/\/[^\s]+/g, '[URL oculta]')); process.exitCode = 1; });
