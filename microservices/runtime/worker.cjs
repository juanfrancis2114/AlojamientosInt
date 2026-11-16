const amqp = require('amqplib');
const { uuid, rpc, get, put } = require('./shared.cjs');
module.exports = ({ q, tx }) => {
  const owner = uuid(),
    channels = (process.env.STOCK_CHANNELS || '').split(',').filter(Boolean);
  let busy = false,
    stopping = false,
    connection,
    channel;
  async function send(kind, event) {
    const p = event.payload;
    if (kind === 'rest') {
      const target = new URL(process.env.BOOKING_REST_STOCK_URL);
      if (process.env.NODE_ENV === 'production' && target.protocol !== 'https:')
        throw Error('HTTPS requerido');
      const r = await fetch(target, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': process.env.BOOKING_API_KEY || process.env.API_KEY,
          'X-Event-ID': event.id,
          'X-Stock-Version': String(event.version),
          'X-Correlation-ID': event.correlation_id,
        },
        body: JSON.stringify({
          item_id: p.alojamientoId + ':' + p.tipoHabitacionCodigo,
          available_units: p.unidadesDisponibles,
          date: p.fecha,
          reason: p.reason,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) throw Error('ACK REST negativo');
      const text = await r.text();
      if (text && JSON.parse(text).success === false) throw Error('ACK REST negativo');
      return;
    }
    if (!channel) {
      if (
        process.env.NODE_ENV === 'production' &&
        !process.env.RABBITMQ_URL?.startsWith('amqps://')
      )
        throw Error('AMQPS requerido');
      connection = await amqp.connect(process.env.RABBITMQ_URL, { timeout: 5000 });
      connection.on('error', () => {
        channel = null;
      });
      connection.on('close', () => {
        channel = null;
      });
      channel = await connection.createConfirmChannel();
      channel.on('error', () => {
        channel = null;
      });
      await channel.assertExchange('booking.events', 'topic', { durable: true });
    }
    const current = channel;
    await new Promise((resolve, reject) => {
      let returned = false;
      const listener = (m) => {
        if (m.properties.messageId === event.id) returned = true;
      };
      const timer = setTimeout(() => {
        current.close().catch(() => {});
        reject(Error('ACK vencido'));
      }, 5000);
      current.on('return', listener);
      current.publish(
        'booking.events',
        'stock.updated',
        Buffer.from(
          JSON.stringify({
            service_id: process.env.NODE_ID || 'NODE_ALO_KAWSAY',
            item_id: p.alojamientoId + ':' + p.tipoHabitacionCodigo,
            available_units: p.unidadesDisponibles,
            date: p.fecha,
          }),
        ),
        {
          persistent: true,
          mandatory: true,
          contentType: 'application/json',
          messageId: event.id,
          correlationId: event.correlation_id,
          headers: { stock_version: Number(event.version) },
        },
        (error) => {
          clearTimeout(timer);
          current.off('return', listener);
          if (error || returned) reject(Error('Publicación no confirmada o sin ruta'));
          else resolve();
        },
      );
    });
  }
  async function tick() {
    if (busy || stopping) return;
    busy = true;
    try {
      const claimed = await tx(async (t) => {
        await t('SELECT 1 FROM schema_manifest FOR UPDATE');
        const lease = await get(t, 'delivery-lease');
        if (lease?.until > Date.now() && lease.owner !== owner) return false;
        await put(t, 'delivery-lease', 'lease', { owner, until: Date.now() + 300000 });
        return true;
      });
      if (!claimed) return;
      const events = await q(
        'SELECT o.*,d.key,d.version,d.rest_ack,d.amqp_ack,d.next_at FROM outbox o JOIN stock_deliveries d ON d.id=o.id WHERE o.published_at IS NULL OR d.rest_ack=false OR d.amqp_ack=false ORDER BY o.occurred_at,d.version LIMIT 200',
      );
      const blocked = new Set();
      let count = 0;
      for (const e of events) {
        if (blocked.has(e.key) || Date.parse(e.next_at) > Date.now()) {
          blocked.add(e.key);
          continue;
        }
        if (count++ >= 20) break;
        try {
          if (!e.published_at) {
            const p = e.payload;
            await rpc('ms_orders', 'ingest', {
              id: e.id,
              service: 'ms_inventory',
              type: e.event_type,
              subject: p.alojamientoId + ':' + p.tipoHabitacionCodigo,
              correlation: e.correlation_id,
              time: new Date(e.occurred_at).toISOString(),
              data: {
                alojamientoId: p.alojamientoId,
                tipoHabitacionCodigo: p.tipoHabitacionCodigo,
                fecha: p.fecha,
                unidadesDisponibles: p.unidadesDisponibles,
              },
            });
            await q('UPDATE outbox SET published_at=now() WHERE id=$1', [e.id]);
          }
          for (const kind of channels) {
            const column = kind === 'rest' ? 'rest_ack' : 'amqp_ack';
            if (e[column]) continue;
            await send(kind, e);
            await q(`UPDATE stock_deliveries SET ${column}=true WHERE id=$1`, [e.id]);
          }
          // Canales desactivados no consumen ni bloquean el feed local.
          for (const [kind, col] of [
            ['rest', 'rest_ack'],
            ['rabbitmq', 'amqp_ack'],
          ])
            if (!channels.includes(kind))
              await q(`UPDATE stock_deliveries SET ${col}=true WHERE id=$1`, [e.id]);
        } catch {
          blocked.add(e.key);
          await q(
            "UPDATE stock_deliveries SET attempts=attempts+1,next_at=now()+least(60,power(2,least(attempts+1,6))) * interval '1 second' WHERE id=$1",
            [e.id],
          );
        }
      }
    } finally {
      await tx(async (t) => {
        const lease = await get(t, 'delivery-lease');
        if (lease?.owner === owner) await put(t, 'delivery-lease', 'lease', { owner, until: 0 });
      }).catch(() => {});
      busy = false;
    }
  }
  const timer = setInterval(
    () => void tick().catch(() => {}),
    Number(process.env.STOCK_POLL_MS) || 2000,
  );
  timer.unref();
  return async () => {
    stopping = true;
    clearInterval(timer);
    while (busy) await new Promise((r) => setTimeout(r, 20));
    await connection?.close().catch(() => {});
  };
};
