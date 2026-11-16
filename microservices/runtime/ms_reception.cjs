const crypto = require('node:crypto');
const {
  rpc,
  uuid,
  fail,
  get,
  put,
  instant,
  config,
  money,
  Decimal,
  today,
} = require('./shared.cjs');
module.exports = async ({ q, tx }) => {
  const encryptionKey = crypto
    .createHash('sha256')
    .update('digital-key:' + (config.encryptionKey || config.jwtSecret))
    .digest();
  function encrypt(value) {
    const iv = crypto.randomBytes(12),
      cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv),
      data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]);
  }
  function decrypt(value) {
    const data = Buffer.from(value),
      cipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, data.subarray(0, 12));
    cipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString();
  }
  async function stay(o) {
    let row = await get(q, 'stay:' + o.orderId);
    if (!row) {
      row = {
        id: uuid(),
        orderId: o.orderId,
        hotel: o.alojamientoId,
        state: 'EXPECTED',
        enabled: o.checkinHabilitadoDesde || instant(o.checkinFecha).toISOString(),
      };
      await tx(async (t) => {
        await t(
          "INSERT INTO stays(id,order_id,hotel_id,start_date,end_date,state,checkin_enabled_at) VALUES($1,$2,$3,$4,$5,'EXPECTED',$6) ON CONFLICT(order_id) DO NOTHING",
          [row.id, o.orderId, o.alojamientoId, o.checkinFecha, o.checkoutFecha, row.enabled],
        );
        const actual = (await t('SELECT id FROM stays WHERE order_id=$1', [o.orderId]))[0];
        row.id = actual.id;
        await put(t, 'stay:' + o.orderId, 'stay', row);
      });
    }
    return row;
  }
  return async (action, b, c = {}) => {
    if (action === 'retryNotifications') {
      const rows = await q(
        "UPDATE reception_notifications SET next_at=now() WHERE state='PENDING' RETURNING order_id",
      );
      return { pending: rows.length, scheduled: true };
    }
    if (action === 'physicalCheckout') {
      if (!c.actor?.roles?.some((r) => ['ADMIN', 'RECEPCION', 'SERVICE'].includes(r)))
        fail(403, 'FORBIDDEN', 'Acceso exclusivo de recepcion');
      if (b.body.llavesRecibidas !== true)
        fail(422, 'VALIDATION_FAILED', 'Confirma la devolucion de acceso');
      if (
        b.body.observaciones !== undefined &&
        (typeof b.body.observaciones !== 'string' || b.body.observaciones.length > 500)
      )
        fail(422, 'VALIDATION_FAILED', 'Observaciones de hasta 500 caracteres');
      b.physicalCheckout = true;
      action = 'checkout';
    }
    if (action === 'notificationStatus')
      return q(
        'SELECT order_id,event_id,state,attempts,last_status,last_error,delivered_at FROM reception_notifications WHERE ($1::uuid IS NULL OR order_id=$1) ORDER BY created_at DESC LIMIT 100',
        [b.orderId || null],
      );
    if (action === 'physical') {
      if (!c.actor?.roles?.some((r) => ['ADMIN', 'RECEPCION', 'SERVICE'].includes(r)))
        fail(403, 'FORBIDDEN', 'Acceso exclusivo de recepcion');
      b.physical = true;
      action = 'checkin';
    }
    const o = await rpc('ms_orders', 'internalGet', { ref: b.ref }, c),
      s = await stay(o);
    let guestClient;
    if (b.physical) {
      const max = o.ocupantes.adultos + (o.ocupantes.ninos || 0);
      if (
        !Number.isInteger(b.body.huespedes_reales) ||
        b.body.huespedes_reales < 1 ||
        b.body.huespedes_reales > max
      )
        fail(422, 'VALIDATION_FAILED', 'Numero real de huespedes invalido');
      if (
        b.body.observaciones !== undefined &&
        (typeof b.body.observaciones !== 'string' || b.body.observaciones.length > 500)
      )
        fail(400, 'VALIDATION_FAILED', 'Observaciones de hasta 500 caracteres');
      guestClient = o.guest_client_id
        ? await rpc('ms_clients', 'getById', { id: o.guest_client_id }, c)
        : await rpc(
            'ms_clients',
            'ensure',
            {
              nombre: o.huespedTitular.nombreCompleto,
              email: o.huespedTitular.email,
              identificacion: o.huespedTitular.identificacion,
              telefono: o.huespedTitular.telefono,
            },
            c,
          );
      if (
        b.body.titularIdentificacion &&
        b.body.titularIdentificacion !== o.huespedTitular.identificacion
      )
        fail(403, 'FORBIDDEN', 'Documento no corresponde al titular');
      b.body.titularIdentificacion = o.huespedTitular.identificacion;
    }
    if (action === 'early') {
      if (o.estado !== 'CONFIRMED') fail(409, 'INVALID_STATE_TRANSITION', 'Reserva no confirmada');
      s.enabled = b.body.autorizado
        ? b.body.habilitadoDesde || new Date().toISOString()
        : instant(o.checkinFecha).toISOString();
      await tx(async (t) => {
        await t('UPDATE stays SET checkin_enabled_at=$2 WHERE id=$1', [s.id, s.enabled]);
        await t(
          'INSERT INTO early_checkin_authorizations(stay_id,authorized,enabled_at,admin_subject,reason) VALUES($1,$2,$3,$4,$5) ON CONFLICT(stay_id) DO UPDATE SET authorized=excluded.authorized,enabled_at=excluded.enabled_at,admin_subject=excluded.admin_subject,reason=excluded.reason',
          [s.id, b.body.autorizado, s.enabled, c.actor.sub, b.body.motivo || null],
        );
        await put(t, 'stay:' + o.orderId, 'stay', s);
      });
      return rpc(
        'ms_orders',
        'fields',
        {
          orderId: o.orderId,
          fields: { earlyCheckinAutorizado: b.body.autorizado, checkinHabilitadoDesde: s.enabled },
        },
        c,
      );
    }
    if (action === 'checkin') {
      if (b.body.titularIdentificacion !== o.huespedTitular.identificacion)
        fail(403, 'FORBIDDEN', 'Documento no corresponde al titular');
      if (o.estado === 'CHECKED_IN') {
        const keys = (
          await q(
            'SELECT secret_ciphertext FROM digital_keys WHERE stay_id=$1 AND revoked_at IS NULL',
            [s.id],
          )
        )[0];
        if (keys) {
          if (b.physical)
            await tx((t) =>
              require('./checkin-notifications.cjs').enqueue(
                t,
                o,
                guestClient,
                b.body,
                c.actor,
                s.response,
              ),
            );
          return {
            ...s.response,
            claveAccesoDigital: decrypt(keys.secret_ciphertext),
            ...(b.physical
              ? {
                  notificacionBooking: (
                    await q('SELECT state FROM reception_notifications WHERE order_id=$1', [
                      o.orderId,
                    ])
                  )[0].state,
                }
              : {}),
          };
        }
      }
      if (o.estado !== 'CONFIRMED')
        fail(409, 'INVALID_STATE_TRANSITION', 'Check-in exige CONFIRMED');
      require('./reception-time.cjs')(o, s.enabled, b.physical, c.actor);
      const allocated = await rpc('ms_inventory', 'assigned', { orderId: o.orderId }, c);
      if (allocated.rooms.length !== o.cantidadHabitaciones)
        fail(409, 'CONFLICT', 'Asignación de inventario no confirmada');
      await rpc(
        'ms_housekeeping',
        'occupy',
        { hotel: o.alojamientoId, orderId: o.orderId, rooms: allocated.rooms },
        c,
      );
      const pin = crypto.randomBytes(12).toString('hex'),
        response = {
          reservaId: o.orderId,
          estado: 'CHECKED_IN',
          habitacionAsignada: '',
          checkInHora: new Date().toISOString(),
          instruccionesAcceso: 'Credencial de demostración; no conectada a cerradura física',
        };
      const physicalRooms = await rpc('ms_rooms', 'all', {}, c);
      const hotelRooms = physicalRooms.rooms.filter(
        (r) => r.hotel_id === o.alojamientoId && r.active,
      );
      response.habitacionAsignada =
        hotelRooms.length === 1
          ? o.alojamientoNombre
          : allocated.rooms
              .map((id) => hotelRooms.find((r) => r.id === id)?.room_number || id.slice(0, 8))
              .join(', ');
      await tx(async (t) => {
        s.response = response;
        s.rooms = allocated.rooms;
        if (b.physical)
          await require('./checkin-notifications.cjs').enqueue(
            t,
            o,
            guestClient,
            b.body,
            c.actor,
            response,
          );
        await put(t, 'stay:' + o.orderId, 'stay', s);
        for (const room of allocated.rooms)
          await t(
            'INSERT INTO room_assignments(stay_id,room_id,hotel_id,allocation_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
            [s.id, room, o.alojamientoId, o.allocationId],
          );
        if (!(await t('SELECT id FROM digital_keys WHERE stay_id=$1', [s.id])).length)
          await t(
            'INSERT INTO digital_keys(stay_id,room_id,secret_ciphertext,key_reference) VALUES($1,$2,$3,$4)',
            [s.id, allocated.rooms[0], encrypt(pin), 'prototype'],
          );
      });
      await rpc(
        'ms_orders',
        'transition',
        {
          orderId: o.orderId,
          expected: 'CONFIRMED',
          state: 'CHECKED_IN',
          fields: { habitacionAsignada: response.habitacionAsignada },
        },
        c,
      );
      await q("UPDATE stays SET state='CHECKED_IN',checked_in_at=$2 WHERE id=$1", [
        s.id,
        response.checkInHora,
      ]);
      const keys = (
        await q(
          'SELECT secret_ciphertext FROM digital_keys WHERE stay_id=$1 AND revoked_at IS NULL',
          [s.id],
        )
      )[0];
      return {
        ...response,
        claveAccesoDigital: decrypt(keys.secret_ciphertext),
        ...(b.physical ? { notificacionBooking: 'PENDING' } : {}),
      };
    }
    if (action === 'checkout') {
      if (o.estado === 'CHECKED_OUT' && s.checkoutResponse) return s.checkoutResponse;
      if (o.estado !== 'CHECKED_IN')
        fail(409, 'INVALID_STATE_TRANSITION', 'Checkout exige CHECKED_IN');
      const charges = b.body.consumosMinibar || [];
      if (!Array.isArray(charges) || charges.length > 50)
        fail(422, 'VALIDATION_FAILED', 'Hasta 50 consumos');
      for (const l of charges)
        if (
          typeof l.item !== 'string' ||
          !l.item.trim() ||
          l.item.length > 80 ||
          !/^\d{1,7}\.\d{2}$/.test(l.precio) ||
          new Decimal(l.precio).lte(0) ||
          !Number.isInteger(l.cantidad ?? 1) ||
          (l.cantidad ?? 1) < 1 ||
          (l.cantidad ?? 1) > 100
        )
          fail(
            422,
            'VALIDATION_FAILED',
            'Consumo invalido: nombre, cantidad 1–100 y precio decimal positivo',
          );
      if (
        b.body.metodoPagoConsumos &&
        !['EFECTIVO', 'TARJETA_REGISTRADA', 'CARGO_A_RESERVA'].includes(b.body.metodoPagoConsumos)
      )
        fail(422, 'VALIDATION_FAILED', 'Metodo de pago invalido');
      const now = new Date().toISOString(),
        tasks = await rpc(
          'ms_housekeeping',
          'checkout',
          {
            hotel: o.alojamientoId,
            orderId: o.orderId,
            rooms: s.rooms,
            checkout: now,
            expectedCheckout: o.checkoutFecha,
          },
          c,
        );
      await q('UPDATE digital_keys SET revoked_at=coalesce(revoked_at,now()) WHERE stay_id=$1', [
        s.id,
      ]);
      const extra = money(
        charges.reduce(
          (sum, l) => sum.plus(new Decimal(l.precio).times(l.cantidad || 1)),
          new Decimal(0),
        ),
      );
      const response = {
        orderId: o.orderId,
        estado: 'CHECKED_OUT',
        habitacionLiberada: o.habitacionAsignada,
        consumosAdicionales: extra,
        claveDigitalRevocada: true,
        checkOutHora: now,
      };
      await tx(async (t) => {
        s.checkoutResponse = response;
        s.tasks = tasks.tasks;
        if (b.physicalCheckout)
          s.checkoutReceipt = {
            admin: c.actor.sub,
            keysReceived: true,
            observations: b.body.observaciones || '',
            at: now,
          };
        await put(t, 'stay:' + o.orderId, 'stay', s);
        for (const l of charges)
          await t(
            'INSERT INTO minibar_charges(stay_id,item,quantity,unit_price,payment_method) VALUES($1,$2,$3,$4,$5)',
            [
              s.id,
              l.item,
              l.cantidad || 1,
              l.precio,
              b.body.metodoPagoConsumos || 'CARGO_A_RESERVA',
            ],
          );
      });
      await rpc('ms_inventory', 'checkout', { orderId: o.orderId, date: today() }, c);
      await rpc(
        'ms_orders',
        'transition',
        { orderId: o.orderId, expected: 'CHECKED_IN', state: 'CHECKED_OUT' },
        c,
      );
      await q("UPDATE stays SET state='CHECKED_OUT',checked_out_at=$2 WHERE id=$1", [s.id, now]);
      return response;
    }
    fail(404, 'NOT_FOUND', 'Operación de recepción inexistente');
  };
};
