const { rpc, nights, uuid, fail, get, put, hash } = require('./shared.cjs');
module.exports = async ({ q, tx }) => {
  // La limpieza es un bloqueo operativo sin caducidad implícita. No se
  // descuenta dos veces una unidad que ya tiene consumo nocturno.
  const dirty =
    "SELECT (r.payload->>'room')::uuid AS room_id FROM service_records r WHERE r.kind='room_readiness' AND r.payload->>'hotel'=$1 AND r.payload->>'type'=$2 AND r.payload->>'state' NOT IN ('READY','OCCUPIED')";
  async function snapshot(t, hotel, type, start, end) {
    return t(
      `SELECT s.*, (SELECT count(*)::int FROM (${dirty}) d WHERE NOT EXISTS (SELECT 1 FROM room_night_usage u WHERE u.hotel_id=s.hotel_id AND u.room_id=d.room_id AND u.night=s.night)) AS operational_blocks FROM inventory_snapshot s WHERE s.hotel_id=$1 AND s.type_code=$2 AND s.night>=$3 AND s.night<$4 ORDER BY s.night`,
      [hotel, type, start, end],
    );
  }
  async function sync() {
    const data = await rpc('ms_rooms', 'all');
    const readiness = await rpc('ms_housekeeping', 'roomStates');
    await tx(async (t) => {
      await t(
        'INSERT INTO room_projection(hotel_id,room_id,type_code,source_version,active) SELECT r.hotel_id,r.id,r.type_code,r.version,r.active FROM jsonb_to_recordset($1::jsonb) AS r(hotel_id text,id uuid,type_code text,version bigint,active boolean) WHERE true ON CONFLICT(hotel_id,room_id) DO UPDATE SET type_code=excluded.type_code,source_version=excluded.source_version,active=excluded.active WHERE excluded.source_version>=room_projection.source_version',
        [JSON.stringify(data.rooms)],
      );
      const projected = readiness.rooms.flatMap((r) => {
        const room = data.rooms.find((x) => x.id === r.room_id);
        return room
          ? [
              {
                room: r.room_id,
                hotel: r.hotel_id,
                type: room.type_code,
                state: r.state,
                version: String(r.version),
              },
            ]
          : [];
      });
      await t(
        "INSERT INTO service_records(id,kind,payload) SELECT 'readiness:'||(r->>'room'),'room_readiness',r FROM jsonb_array_elements($1::jsonb) r WHERE true ON CONFLICT(id) DO UPDATE SET payload=excluded.payload WHERE coalesce((service_records.payload->>'version')::bigint,0)<(excluded.payload->>'version')::bigint",
        [JSON.stringify(projected)],
      );
    });
  }
  async function ensure(t, hotel, type, days) {
    await t(
      'INSERT INTO stock_nights(hotel_id,type_code,night,total_units) SELECT $1::hotel_code,$2::room_type_code,d.night,(SELECT count(*)::int FROM room_projection WHERE hotel_id=$1::hotel_code AND type_code=$2::room_type_code AND active=true) FROM unnest($3::date[]) AS d(night) ORDER BY d.night ON CONFLICT DO NOTHING',
      [hotel, type, days],
    );
    await t(
      'SELECT 1 FROM stock_nights WHERE hotel_id=$1 AND type_code=$2 AND night=ANY($3::date[]) ORDER BY night FOR UPDATE',
      [hotel, type, days],
    );
  }
  async function changes(t, hotel, type, days, reason, context) {
    if (!days.length) return;
    await t(
      'UPDATE stock_nights SET version=version+1,last_emitted_epoch_ms=greatest(last_emitted_epoch_ms+1,floor(extract(epoch FROM clock_timestamp())*1000)::bigint) WHERE hotel_id=$1 AND type_code=$2 AND night=ANY($3::date[])',
      [hotel, type, days],
    );
    const sorted = [...days].sort(),
      end = new Date(Date.parse(sorted.at(-1)) + 86400000).toISOString().slice(0, 10);
    const stocks = await snapshot(t, hotel, type, sorted[0], end);
    const events = stocks
      .filter((r) =>
        days.includes(
          typeof r.night === 'string' ? r.night.slice(0, 10) : r.night.toISOString().slice(0, 10),
        ),
      )
      .map((r) => {
        const date =
          typeof r.night === 'string' ? r.night.slice(0, 10) : r.night.toISOString().slice(0, 10);
        return {
          id: uuid(),
          key: hotel + ':' + type + ':' + date,
          version: String(r.version),
          correlation: context?.correlation || uuid(),
          payload: {
            alojamientoId: hotel,
            tipoHabitacionCodigo: type,
            fecha: date,
            unidadesDisponibles: Math.max(0, r.available_units - r.operational_blocks),
            reason,
          },
        };
      });
    await t(
      "INSERT INTO outbox(id,aggregate_key,aggregate_version,event_type,correlation_id,payload) SELECT e.id,e.key,e.version,'alojamiento.stock.actualizado',e.correlation,e.payload FROM jsonb_to_recordset($1::jsonb) AS e(id uuid,key text,version bigint,correlation text,payload jsonb)",
      [JSON.stringify(events)],
    );
    await t(
      'INSERT INTO stock_deliveries(id,key,version) SELECT e.id,e.key,e.version FROM jsonb_to_recordset($1::jsonb) AS e(id uuid,key text,version bigint)',
      [JSON.stringify(events)],
    );
  }

  return async (action, b, c = {}) => {
    const hotel = b.hotel || b.alojamientoId,
      type = b.type || b.tipoHabitacionCodigo || 'SUITE_DELUXE';
    if (action === 'assignments')
      return q(
        "SELECT DISTINCT a.order_id,u.room_id FROM allocations a JOIN room_night_usage u ON u.allocation_id=a.id WHERE a.state='COMMITTED'",
      );
    if (action === 'deliveries')
      return (await q('SELECT rest_ack,amqp_ack,attempts FROM stock_deliveries')).map((d) => ({
        rest: d.rest_ack,
        rabbitmq: d.amqp_ack,
        attempts: d.attempts,
      }));
    if (
      ['availability', 'snapshot', 'prepare', 'load', 'block', 'readiness', 'resize'].includes(
        action,
      )
    )
      await sync();
    if (action === 'resize')
      return tx(async (t) => {
        if (!Number.isInteger(b.count) || b.count < 1 || b.count > 50)
          fail(422, 'VALIDATION_FAILED', 'Cantidad de habitaciones de 1 a 50');
        const rooms = await t(
          'SELECT room_id FROM room_projection WHERE hotel_id=$1 AND type_code=$2 AND active=true ORDER BY room_id FOR UPDATE',
          [hotel, type],
        );
        const days = await t(
          "SELECT night::text AS night,total_units FROM stock_nights WHERE hotel_id=$1 AND type_code=$2 AND night >= (now() AT TIME ZONE 'America/Guayaquil')::date ORDER BY night FOR UPDATE",
          [hotel, type],
        );
        if (rooms.length === b.count && days.every((d) => d.total_units === b.count))
          return { habitaciones: b.count };
        const removable = await t(
          "SELECT r.room_id FROM room_projection r WHERE r.hotel_id=$1 AND r.type_code=$2 AND r.active=true AND NOT EXISTS(SELECT 1 FROM room_night_usage u WHERE u.hotel_id=r.hotel_id AND u.room_id=r.room_id AND u.night >= (now() AT TIME ZONE 'America/Guayaquil')::date) AND NOT EXISTS(SELECT 1 FROM service_records s WHERE s.id='readiness:'||r.room_id::text AND s.payload->>'state'<>'READY') ORDER BY r.room_id",
          [hotel, type],
        );
        const decrease = Math.max(0, rooms.length - b.count);
        if (removable.length < decrease)
          fail(
            409,
            'CONFLICT',
            'No puedes reducir a esa cantidad: hay habitaciones reservadas, ocupadas o en preparacion. Cancela o completa esas estancias primero.',
          );
        const physical = await rpc(
          'ms_rooms',
          'resize',
          {
            hotel,
            type,
            count: b.count,
            remove: removable.slice(0, decrease).map((r) => r.room_id),
          },
          c,
        );
        for (const r of physical.rooms)
          await t(
            'INSERT INTO room_projection(hotel_id,room_id,type_code,source_version,active) VALUES($1,$2,$3,$4,$5) ON CONFLICT(hotel_id,room_id) DO UPDATE SET active=excluded.active,source_version=excluded.source_version',
            [hotel, r.id, type, r.version, r.active],
          );
        await t(
          "UPDATE stock_nights SET total_units=$3 WHERE hotel_id=$1 AND type_code=$2 AND night >= (now() AT TIME ZONE 'America/Guayaquil')::date",
          [hotel, type, b.count],
        );
        await changes(
          t,
          hotel,
          type,
          days.map((d) => d.night),
          'INVENTORY_LOADED',
          c,
        );
        return { habitaciones: b.count };
      });
    if (action === 'readiness')
      return tx(async (t) => {
        const rows = await t(
          "SELECT type_code,night::text AS night FROM stock_nights WHERE hotel_id=$1 AND night >= (now() AT TIME ZONE 'America/Guayaquil')::date ORDER BY type_code,night FOR UPDATE",
          [hotel],
        );
        for (const code of [...new Set(rows.map((r) => r.type_code))])
          await changes(
            t,
            hotel,
            code,
            rows.filter((r) => r.type_code === code).map((r) => r.night),
            'ROOM_READINESS_CHANGED',
            c,
          );
        return { updated: true };
      });
    if (action === 'availability' || action === 'snapshot')
      return tx(async (t) => {
        const days = nights(b.start, b.end, { past: action === 'snapshot' });
        await ensure(t, hotel, type, days);
        const raw = await snapshot(t, hotel, type, b.start, b.end);
        const rows = raw.map((r) => ({
          fecha:
            typeof r.night === 'string' ? r.night.slice(0, 10) : r.night.toISOString().slice(0, 10),
          tipoHabitacionCodigo: r.type_code,
          habitacionesTotales: r.total_units,
          reservadas: r.reserved_units,
          bloqueadas: r.blocked_units + r.operational_blocks,
          disponibles: Math.max(0, r.available_units - r.operational_blocks),
        }));
        return {
          alojamientoId: hotel,
          desde: b.start,
          hasta: b.end,
          generadoEn: new Date().toISOString(),
          hash: hash(rows),
          noches: rows,
          remaining: Math.min(...rows.map((r) => r.disponibles)),
        };
      });
    if (action === 'prepare')
      return tx(async (t) => {
        const days = nights(b.start, b.end);
        if (!Number.isInteger(b.quantity) || b.quantity < 1 || b.quantity > 10)
          fail(422, 'VALIDATION_FAILED', 'Cantidad inválida');
        await ensure(t, hotel, type, days);
        if (await get(t, 'aborted:' + b.orderId)) fail(409, 'CONFLICT', 'Intención abortada');
        const old = (await t('SELECT * FROM allocations WHERE order_id=$1', [b.orderId]))[0];
        if (old) {
          if (old.operation_id !== b.operationId || old.quantity !== b.quantity)
            fail(422, 'VALIDATION_FAILED', 'Asignación reutilizada');
          if (old.state === 'RELEASED') fail(409, 'CONFLICT', 'Asignación liberada');
          return { allocationId: old.id };
        }
        const free = await snapshot(t, hotel, type, b.start, b.end);
        if (Math.min(...free.map((r) => r.available_units - r.operational_blocks)) < b.quantity)
          fail(409, 'OUT_OF_STOCK', 'Sin habitaciones disponibles para las fechas solicitadas');
        const rooms = await t(
          "SELECT r.room_id FROM room_projection r WHERE r.hotel_id=$1 AND r.type_code=$2 AND r.active=true AND NOT EXISTS(SELECT 1 FROM service_records s WHERE s.id='readiness:'||r.room_id::text AND s.payload->>'state' NOT IN ('READY','OCCUPIED')) AND NOT EXISTS(SELECT 1 FROM room_night_usage u WHERE u.hotel_id=r.hotel_id AND u.room_id=r.room_id AND u.night>=$3 AND u.night<$4) ORDER BY r.room_id LIMIT $5",
          [hotel, type, b.start, b.end, b.quantity],
        );
        if (rooms.length < b.quantity)
          fail(409, 'OUT_OF_STOCK', 'Sin habitaciones continuas para la estancia');
        const id = uuid();
        await t(
          "INSERT INTO allocations(id,hotel_id,order_id,operation_id,state,start_date,end_date,quantity,reconcile_after) VALUES($1,$2,$3,$4,'HELD',$5,$6,$7,now()+interval '30 seconds')",
          [id, hotel, b.orderId, b.operationId, b.start, b.end, b.quantity],
        );
        for (const r of rooms)
          for (const d of days)
            await t(
              'INSERT INTO room_night_usage(hotel_id,room_id,type_code,night,allocation_id) VALUES($1,$2,$3,$4,$5)',
              [hotel, r.room_id, type, d, id],
            );
        await changes(t, hotel, type, days, 'ORDER_CREATED', c);
        return { allocationId: id, rooms: rooms.map((r) => r.room_id) };
      });
    if (action === 'confirm' || action === 'release')
      return tx(async (t) => {
        // Tombstone evita que un prepare tardío reviva una intención abortada.
        if (action === 'release')
          await put(t, 'aborted:' + b.orderId, 'tombstone', { at: Date.now() });
        const a = (
          await t(
            'SELECT *,start_date::text AS start,end_date::text AS end FROM allocations WHERE order_id=$1 FOR UPDATE',
            [b.orderId],
          )
        )[0];
        if (!a) {
          if (action === 'release') return { released: true };
          fail(404, 'NOT_FOUND', 'Asignación inexistente');
        }
        if (action === 'confirm') {
          if (a.state === 'RELEASED') fail(409, 'INVALID_STATE_TRANSITION', 'Asignación liberada');
          await t(
            "UPDATE allocations SET state='COMMITTED',decision_version=greatest(decision_version,$2) WHERE id=$1",
            [a.id, b.version || 1],
          );
          return { confirmed: true, allocationId: a.id };
        }
        if (a.state !== 'RELEASED') {
          const days = nights(a.start, a.end, { past: true });
          await ensure(t, a.hotel_id, type, days);
          await t('DELETE FROM room_night_usage WHERE allocation_id=$1', [a.id]);
          await t("UPDATE allocations SET state='RELEASED' WHERE id=$1", [a.id]);
          await changes(t, a.hotel_id, type, days, 'ORDER_CANCELLED', c);
        }
        return { released: true };
      });
    if (action === 'checkout')
      return tx(async (t) => {
        const a = (
          await t(
            'SELECT *,start_date::text AS start,end_date::text AS end FROM allocations WHERE order_id=$1 FOR UPDATE',
            [b.orderId],
          )
        )[0];
        if (!a) fail(404, 'NOT_FOUND', 'Asignacion inexistente');
        const rows = await t(
          'SELECT DISTINCT type_code,night::text AS night FROM room_night_usage WHERE allocation_id=$1 AND night >= $2 ORDER BY night',
          [a.id, b.date],
        );
        for (const code of [...new Set(rows.map((r) => r.type_code))]) {
          const days = rows.filter((r) => r.type_code === code).map((r) => r.night);
          await ensure(t, a.hotel_id, code, days);
          await t(
            'DELETE FROM room_night_usage WHERE allocation_id=$1 AND type_code=$2 AND night >= $3',
            [a.id, code, b.date],
          );
          await changes(t, a.hotel_id, code, days, 'EARLY_CHECKOUT', c);
        }
        return { released: true };
      });
    if (action === 'assigned') {
      const rows = await q(
        'SELECT DISTINCT u.room_id FROM room_night_usage u JOIN allocations a ON a.id=u.allocation_id WHERE a.order_id=$1 AND a.state=$2',
        [b.orderId, 'COMMITTED'],
      );
      return { rooms: rows.map((r) => r.room_id) };
    }
    if (action === 'load')
      return tx(async (t) => {
        const days = nights(b.start, b.end, { past: true });
        await ensure(t, hotel, type, days);
        await changes(t, hotel, type, days, 'INVENTORY_LOADED', c);
        return { noches: days.length };
      });
    if (action === 'block')
      return tx(async (t) => {
        const days = nights(b.start, b.end, { past: true });
        await ensure(t, hotel, type, days);
        const old = await get(t, 'block-event:' + b.eventId);
        if (old) return old;
        const rooms = b.roomId
          ? [{ room_id: b.roomId }]
          : await t(
              'SELECT room_id FROM room_projection r WHERE hotel_id=$1 AND type_code=$2 AND active=true AND NOT EXISTS(SELECT 1 FROM room_night_usage u WHERE u.room_id=r.room_id AND u.hotel_id=r.hotel_id AND u.night>=$3 AND u.night<$4) LIMIT $5',
              [hotel, type, b.start, b.end, b.quantity || 1],
            );
        if (rooms.length !== (b.quantity || 1))
          fail(409, 'OUT_OF_STOCK', 'Bloqueo afectaría una reserva');
        const ids = [];
        for (const r of rooms) {
          if (
            (
              await t(
                'SELECT 1 FROM room_night_usage WHERE hotel_id=$1 AND room_id=$2 AND night>=$3 AND night<$4',
                [hotel, r.room_id, b.start, b.end],
              )
            ).length
          )
            fail(409, 'CONFLICT', 'La habitación tiene una reserva');
          const id = uuid();
          ids.push(id);
          await t(
            "INSERT INTO room_blocks(id,hotel_id,room_id,reason,starts_at,ends_at,state,source_event_id) VALUES($1,$2,$3,$4,$5,$6,'ACTIVE',$7)",
            [
              id,
              hotel,
              r.room_id,
              b.reason || 'MANUAL',
              b.start + 'T14:00:00-05:00',
              b.end + 'T14:00:00-05:00',
              uuid(),
            ],
          );
          for (const d of days)
            await t(
              'INSERT INTO room_night_usage(hotel_id,room_id,type_code,night,block_id) VALUES($1,$2,$3,$4,$5)',
              [hotel, r.room_id, type, d, id],
            );
        }
        await changes(t, hotel, type, days, 'ROOM_BLOCKED', c);
        const result = { ids };
        await put(t, 'block-event:' + b.eventId, 'block', result);
        return result;
      });
    if (action === 'unblock')
      return tx(async (t) => {
        for (const id of b.ids) {
          const block = (
            await t(
              "SELECT *, (starts_at AT TIME ZONE 'America/Guayaquil')::date::text AS start,(ends_at AT TIME ZONE 'America/Guayaquil')::date::text AS end FROM room_blocks WHERE id=$1 FOR UPDATE",
              [id],
            )
          )[0];
          if (block?.state === 'ACTIVE') {
            const days = nights(block.start, block.end, { past: true });
            await ensure(t, block.hotel_id, type, days);
            await t('DELETE FROM room_night_usage WHERE block_id=$1', [id]);
            await t("UPDATE room_blocks SET state='RELEASED' WHERE id=$1", [id]);
            await changes(t, block.hotel_id, type, days, 'ROOM_UNBLOCKED', c);
          }
        }
        return { released: true };
      });
    fail(404, 'NOT_FOUND', 'Operación de inventario desconocida');
  };
};
