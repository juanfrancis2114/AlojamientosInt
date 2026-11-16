const { rpc, uuid, fail, get, put, today } = require('./shared.cjs');
module.exports =
  async ({ q, tx }) =>
  async (action, b, c = {}) => {
    if (action === 'roomStates') return { rooms: await q('SELECT * FROM room_readiness') };
    if (action === 'occupy')
      return tx(async (t) => {
        const old = await get(t, 'occupy:' + b.orderId);
        if (old) return old;
        for (const room of [...b.rooms].sort()) {
          await t(
            "INSERT INTO room_readiness(hotel_id,room_id,state) VALUES($1,$2,'READY') ON CONFLICT DO NOTHING",
            [b.hotel, room],
          );
          const r = (
            await t(
              'SELECT state FROM room_readiness WHERE hotel_id=$1 AND room_id=$2 FOR UPDATE',
              [b.hotel, room],
            )
          )[0];
          if (r.state !== 'READY') fail(409, 'CONFLICT', 'Habitación no preparada');
          await t(
            "UPDATE room_readiness SET state='OCCUPIED',version=version+1 WHERE hotel_id=$1 AND room_id=$2",
            [b.hotel, room],
          );
        }
        return put(t, 'occupy:' + b.orderId, 'occupancy', { occupied: true });
      });
    if (action === 'checkout') {
      const tasks = await tx(async (t) => {
        const result = [];
        for (const room of b.rooms) {
          let task = await get(t, 'task-order:' + b.orderId + ':' + room);
          if (!task) {
            task = {
              id: uuid(),
              eventId: uuid(),
              room,
              hotel: b.hotel,
              orderId: b.orderId,
              start: today(),
              end: new Date(Date.parse(today()) + 86400000).toISOString().slice(0, 10),
              blocks: [],
            };
            await t(
              "INSERT INTO cleaning_tasks(id,hotel_id,room_id,source_event_id,state,checkout_at,due_at) VALUES($1,$2,$3,$4,'PENDING',$5,$6)",
              [
                task.id,
                b.hotel,
                room,
                task.eventId,
                b.checkout,
                new Date(
                  Math.max(
                    Date.parse(b.checkout),
                    Date.parse(b.expectedCheckout + 'T14:00:00-05:00'),
                  ),
                ),
              ],
            );
            await t(
              "UPDATE room_readiness SET state='DIRTY',ready_at=NULL,version=version+1 WHERE hotel_id=$1 AND room_id=$2",
              [b.hotel, room],
            );
            await put(t, 'task-order:' + b.orderId + ':' + room, 'task', task);
          }
          result.push(task);
        }
        return result;
      });
      await rpc('ms_inventory', 'readiness', { hotel: b.hotel }, c);
      return { tasks: tasks.map((t) => t.id) };
    }
    if (action === 'tasks')
      return {
        tasks: await q(
          'SELECT id,hotel_id,room_id,state,checkout_at,due_at FROM cleaning_tasks ORDER BY due_at',
        ),
      };
    if (action === 'complete') {
      const row = (await q('SELECT * FROM cleaning_tasks WHERE id=$1', [b.id]))[0];
      if (!row) fail(404, 'NOT_FOUND', 'Tarea inexistente');
      if (row.state === 'COMPLETED') return { id: b.id, state: 'READY' };
      const record = (
        await q("SELECT id,payload FROM service_records WHERE kind='task' AND payload->>'id'=$1", [
          b.id,
        ])
      )[0];
      if (record?.payload.blocks.length)
        await rpc('ms_inventory', 'unblock', { ids: record.payload.blocks }, c);
      const result = await tx(async (t) => {
        await t(
          "UPDATE cleaning_tasks SET state='COMPLETED',started_at=coalesce(started_at,now()),disinfected_at=now(),inspected_at=now(),completed_at=now() WHERE id=$1",
          [b.id],
        );
        await t(
          "UPDATE room_readiness SET state='READY',ready_at=now(),version=version+1 WHERE hotel_id=$1 AND room_id=$2",
          [row.hotel_id, row.room_id],
        );
        return { id: b.id, state: 'READY' };
      });
      await rpc('ms_inventory', 'readiness', { hotel: row.hotel_id }, c);
      return result;
    }
    fail(404, 'NOT_FOUND', 'Operación de limpieza inexistente');
  };
