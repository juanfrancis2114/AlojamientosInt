const { fail, uuid } = require('./shared.cjs');
module.exports = async ({ q, tx }) => {
  // Renombrado idempotente del texto genérico, sin cambiar IDs ni tipos vendidos.
  await q('UPDATE room_types SET name=$1 WHERE name=$2', [
    'Habitación simple',
    'Habitacion disponible',
  ]);
  if (process.env.SEED_DEMO === 'true' && !(await q('SELECT id FROM room_types LIMIT 1')).length) {
    await q(
      "INSERT INTO room_types(hotel_id,code,name,adult_capacity,child_capacity) VALUES('HTL-KAWSAY-001','SUITE_DELUXE','Suite Deluxe',2,1)",
    );
    for (let i = 1; i <= 2; i++)
      await q(
        "INSERT INTO rooms(id,hotel_id,type_code,room_number) VALUES($1,'HTL-KAWSAY-001','SUITE_DELUXE',$2)",
        [uuid(), String(400 + i)],
      );
  }
  return async (action, b) => {
    if (action === 'resize')
      return tx(async (t) => {
        if (!Number.isInteger(b.count) || b.count < 1 || b.count > 50 || !Array.isArray(b.remove))
          fail(422, 'VALIDATION_FAILED', 'Cantidad de habitaciones de 1 a 50');
        const type = (
          await t('SELECT code FROM room_types WHERE hotel_id=$1 AND code=$2 FOR UPDATE', [
            b.hotel,
            b.type,
          ])
        )[0];
        if (!type) fail(404, 'NOT_FOUND', 'Tipo de habitacion inexistente');
        const current = await t(
          'SELECT * FROM rooms WHERE hotel_id=$1 AND type_code=$2 ORDER BY room_number FOR UPDATE',
          [b.hotel, b.type],
        );
        const active = current.filter((r) => r.active);
        if (b.count < active.length) {
          if (
            b.remove.length !== active.length - b.count ||
            new Set(b.remove).size !== b.remove.length ||
            b.remove.some((id) => !active.some((r) => r.id === id))
          )
            fail(409, 'CONFLICT', 'Retiro de habitaciones invalido');
          await t(
            'UPDATE rooms SET active=false,version=version+1 WHERE hotel_id=$1 AND id=ANY($2::uuid[])',
            [b.hotel, b.remove],
          );
        } else if (b.count > active.length) {
          let number = Math.max(0, ...current.map((r) => Number(r.room_number) || 0));
          for (let i = active.length; i < b.count; i++)
            await t('INSERT INTO rooms(id,hotel_id,type_code,room_number) VALUES($1,$2,$3,$4)', [
              uuid(),
              b.hotel,
              b.type,
              String(++number).padStart(3, '0'),
            ]);
        }
        return {
          rooms: await t('SELECT * FROM rooms WHERE hotel_id=$1 AND type_code=$2', [
            b.hotel,
            b.type,
          ]),
        };
      });
    if (action === 'provision')
      return tx(async (t) => {
        if (
          !/^HTL-KAWSAY-[A-F0-9]{16}$/.test(b.hotel || '') ||
          b.type !== 'SUITE_DELUXE' ||
          !Number.isInteger(b.count) ||
          b.count < 1 ||
          b.count > 50 ||
          !Number.isInteger(b.adults) ||
          b.adults < 1 ||
          b.adults > 20 ||
          !Number.isInteger(b.children) ||
          b.children < 0 ||
          b.children > 10
        )
          fail(400, 'VALIDATION_FAILED', 'Configuracion de habitaciones invalida');
        await t(
          "INSERT INTO room_types(hotel_id,code,name,adult_capacity,child_capacity) VALUES($1,$2,'Habitación simple',$3,$4) ON CONFLICT(hotel_id,code) DO NOTHING",
          [b.hotel, b.type, b.adults, b.children],
        );
        const type = (
          await t('SELECT * FROM room_types WHERE hotel_id=$1 AND code=$2', [b.hotel, b.type])
        )[0];
        if (type.adult_capacity !== b.adults || type.child_capacity !== b.children)
          fail(409, 'CONFLICT', 'Tipo ya configurado con otra capacidad');
        for (let i = 1; i <= b.count; i++)
          await t(
            'INSERT INTO rooms(id,hotel_id,type_code,room_number) VALUES($1,$2,$3,$4) ON CONFLICT(hotel_id,room_number) DO NOTHING',
            [uuid(), b.hotel, b.type, String(i).padStart(3, '0')],
          );
        const rows = await t('SELECT id FROM rooms WHERE hotel_id=$1', [b.hotel]);
        if (rows.length !== b.count) fail(409, 'CONFLICT', 'Cantidad de habitaciones incompatible');
        return { hotel: b.hotel, rooms: rows.length };
      });
    if (action === 'all')
      return { types: await q('SELECT * FROM room_types'), rooms: await q('SELECT * FROM rooms') };
    const types = await q('SELECT * FROM room_types WHERE hotel_id=$1 AND active=true', [b.hotel]);
    if (!types.length) fail(404, 'NOT_FOUND', 'Alojamiento o tipo inexistente');
    if (action === 'type') {
      const t = types.find((t) => t.code === b.type);
      if (!t) fail(404, 'NOT_FOUND', 'Tipo inexistente');
      return t;
    }
    return {
      alojamientoId: b.hotel,
      habitaciones: await Promise.all(
        types.map(async (t) => ({
          codigo: t.code,
          nombre: t.name,
          capacidadAdultos: t.adult_capacity,
          capacidadNinos: t.child_capacity,
          precioBaseNoche: '120.00',
          habitacionesTotales: Number(
            (
              await q(
                'SELECT count(*)::int AS n FROM rooms WHERE hotel_id=$1 AND type_code=$2 AND active=true',
                [b.hotel, t.code],
              )
            )[0].n,
          ),
        })),
      ),
    };
  };
};
