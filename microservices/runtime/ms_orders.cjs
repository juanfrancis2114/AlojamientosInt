const {
  rpc,
  uuid,
  hash,
  get,
  put,
  records,
  fail,
  Problem,
  documentValid,
  instant,
  money,
  Decimal,
  paginate,
  emit,
} = require('./shared.cjs');
module.exports = async ({ q, tx }) => {
  const view = (o) => {
    const { clientId: _client, allocationId: _allocation, ...result } = o;
    return result;
  };
  async function resolve(ref, actor) {
    const rows=(await records(q,'order')).filter(o=>[o.orderId,o.external_order_id,o.codigoReserva,...(/^BKG-[A-Z0-9]+$/i.test(ref||'')?[o.saga_id,o.payment_reference]:[])].includes(ref));
    if(rows.length>1)fail(409,'CONFLICT','Identificador ambiguo');
    const o=rows[0];
    if (!o) fail(404, 'NOT_FOUND', 'Reserva inexistente');
    if (
      actor &&
      !actor.roles?.includes('SERVICE') &&
      !actor.roles?.includes('ADMIN') &&
      o.clientId !== actor.sub && (!actor.email||o.huespedTitular?.email?.toLowerCase()!==actor.email.toLowerCase())
    )
      fail(403, 'FORBIDDEN', 'Reserva ajena');
    return o;
  }
  async function feed(t, event) {
    if ((await t('SELECT 1 FROM event_feed WHERE event_id=$1', [event.id])).length) return;
    const row = (
      await t('UPDATE feed_counter SET last_value=last_value+1 RETURNING last_value')
    )[0];
    await t(
      'INSERT INTO event_feed(sequence,event_id,source_service,type,subject,correlation_id,occurred_at,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [
        row.last_value,
        event.id,
        event.service,
        event.type,
        event.subject,
        event.correlation,
        event.time,
        event.data,
      ],
    );
  }
  async function event(t, o, type, c) {
    const id = uuid(),
      data = {
        orderId: o.orderId,
        external_order_id: o.external_order_id,
        estado: o.estado,
        alojamientoId: o.alojamientoId,
        total: o.total,
        ...(o.saga_id ? { saga_id: o.saga_id } : {}),
      };
    await feed(t, {
      id,
      service: 'ms_orders',
      type,
      subject: o.orderId,
      correlation: c.correlation || uuid(),
      time: new Date().toISOString(),
      data,
    });
  }
  async function saveOrder(t, o) {
    await t('UPDATE orders SET state=$2,allocation_id=$3,version=version+1 WHERE id=$1', [
      o.orderId,
      o.estado,
      o.allocationId || null,
    ]);
    await put(t, 'order:' + o.orderId, 'order', o);
  }
  async function complete(intent, status, body) {
    return tx(async (t) => {
      if(intent.action==='create'&&status===201){const current=(await t('SELECT state FROM orders WHERE id=$1 FOR UPDATE',[intent.orderId]))[0];if(current?.state==='CANCELLED'){status=409;body={type:'about:blank',title:'Reserva compensada',status:409,detail:'La Saga ya canceló esta intención antes de responder',instance:'/api/v2/alojamientos/orders/create',code:'CONFLICT'};}}
      await t(
        "UPDATE idempotency_requests SET state='COMPLETED',response_status=$3,response_body=$4,response_headers=$5 WHERE client_id=$1 AND key=$2",
        [
          intent.client,
          intent.key,
          status,
          body,
          status === 201 ? { Location: '/api/v2/alojamientos/orders/' + body.orderId } : {},
        ],
      );
      return { status, body };
    });
  }
  async function finish(intent, c = {}) {
    const decision = (
      await q('SELECT * FROM inventory_decisions WHERE operation_id=$1', [intent.operationId])
    )[0];
    if (decision?.decision === 'COMMIT') {
      await rpc(
        'ms_inventory',
        intent.action === 'create' ? 'confirm' : 'release',
        { orderId: intent.orderId, version: decision.version },
        c,
      );
      await q('UPDATE inventory_decisions SET inventory_ack_at=now() WHERE operation_id=$1', [
        intent.operationId,
      ]);
      return complete(intent, intent.action === 'create' ? 201 : 200, intent.response);
    }
    await tx(async (t) => {
      if (decision)
        await t(
          "UPDATE inventory_decisions SET decision='ABORT' WHERE operation_id=$1 AND decision='UNDECIDED'",
          [intent.operationId],
        );
    });
    await rpc('ms_inventory', 'release', { orderId: intent.orderId }, c);
    if (intent.action === 'create') {
      const o = await get(q, 'order:' + intent.orderId);
      if (o && o.estado === 'PENDING') {
        o.estado = 'CANCELLED';
        await tx((t) => saveOrder(t, o));
      }
    }
    return complete(
      intent,
      intent.error?.status || 503,
      intent.error?.body || {
        type: 'about:blank',
        title: 'Compra no confirmada',
        status: 503,
        detail: 'Se abortó la intención antes de confirmar inventario',
        instance: '/api/v2/alojamientos/orders/create',
        code: 'PROVIDER_DISABLED',
      },
    );
  }
  let recovering = false;
  const recover = async () => {
    if (recovering) return;
    recovering = true;
    try {
      const aborted=await q("SELECT operation_id,order_id FROM inventory_decisions WHERE decision='ABORT' AND inventory_ack_at IS NULL");
      for(const r of aborted)try{await rpc('ms_inventory','release',{orderId:r.order_id},{correlation:uuid()});await q('UPDATE inventory_decisions SET inventory_ack_at=now() WHERE operation_id=$1',[r.operation_id]);}catch{}
      const pending = await q(
        "SELECT client_id,key FROM idempotency_requests WHERE state='IN_PROGRESS' AND first_seen_at<now()-interval '30 seconds'",
      );
      for (const r of pending) {
        const intent = await get(q, 'intent:' + hash(r.client_id + ':' + r.key));
        if (intent) await finish(intent, { correlation: uuid() }).catch(() => {});
        else await complete({client:r.client_id,key:r.key,action:'unknown'},503,{type:'about:blank',title:'Intención interrumpida',status:503,detail:'No se inició la compra; reintentar con una nueva intención',instance:'/api/v2/alojamientos/orders/create',code:'PROVIDER_DISABLED'});
      }
    } finally {
      recovering = false;
    }
  };
  return Object.assign(
    async (action, b, c = {}) => {
      if (action === 'recover') {
        await recover();
        return { ok: true };
      }
      if (action === 'ingest') {
        const allowed = [
          'alojamiento.stock.actualizado',
          'alojamiento.checkin.completado',
          'alojamiento.checkout.completado',
        ];
        if (!allowed.includes(b.type)) fail(400, 'VALIDATION_FAILED', 'Evento no permitido');
        const permitted =
          b.type === 'alojamiento.stock.actualizado'
            ? ['alojamientoId', 'tipoHabitacionCodigo', 'fecha', 'unidadesDisponibles']
            : ['orderId', 'external_order_id', 'estado'];
        if (Object.keys(b.data).some((k) => !permitted.includes(k)))
          fail(400, 'VALIDATION_FAILED', 'Evento contiene campos no permitidos');
        await tx((t) => feed(t, b));
        return { ok: true };
      }
      if (action === 'decision') {
        const d = (
          await q(
            'SELECT decision,action,version FROM inventory_decisions WHERE order_id=$1 ORDER BY updated_at DESC LIMIT 1',
            [b.orderId],
          )
        )[0];
        return d || { decision: 'ABORT' };
      }
      if (action === 'get') return view(await resolve(b.ref, c.actor));
      if (action === 'internalGet') return resolve(b.ref);
      if(action==='operations')return {orders:await records(q,'order'),cancellations:await q('SELECT order_id,requested_by,reason FROM cancellations')};
      if (action === 'fields')
        return tx(async (t) => {
          await t('SELECT 1 FROM orders WHERE id=$1 FOR UPDATE', [b.orderId]);
          const o = await get(t, 'order:' + b.orderId);
          if (!o || o.estado !== 'CONFIRMED')
            fail(409, 'INVALID_STATE_TRANSITION', 'Reserva no confirmada');
          for (const key of Object.keys(b.fields))
            if (!['earlyCheckinAutorizado', 'checkinHabilitadoDesde'].includes(key))
              fail(400, 'VALIDATION_FAILED', 'Campo no autorizado');
          Object.assign(o, b.fields);
          await saveOrder(t, o);
          return view(o);
        });
      if (action === 'list') {
        let rows = (await records(q, 'order')).filter(
          (o) => c.actor.roles?.some(r=>['SERVICE','ADMIN'].includes(r)) || o.clientId === c.actor.sub || (c.actor.email&&o.huespedTitular?.email?.toLowerCase()===c.actor.email.toLowerCase()),
        );
        if (b.saga_id) rows = rows.filter((o) => o.saga_id === b.saga_id);
        if (b.idempotency_key) {
          const r = (
            await q('SELECT order_id FROM idempotency_requests WHERE client_id=$1 AND key=$2', [
              c.actor.sub,
              b.idempotency_key,
            ])
          )[0];
          rows = rows.filter((o) => o.orderId === r?.order_id);
        }
        return paginate(rows.map(view), b);
      }
      if (action === 'feed') {
        const after = Number(b.after || 0),
          limit = Number(b.limit || 50);
        if (
          !Number.isSafeInteger(after) ||
          after < 0 ||
          !Number.isInteger(limit) ||
          limit < 1 ||
          limit > 200
        )
          fail(400, 'VALIDATION_FAILED', 'Cursor inválido');
        const rows = await q(
          'SELECT * FROM event_feed WHERE sequence>$1 AND ($2::text IS NULL OR type=$2) ORDER BY sequence LIMIT $3',
          [after, b.type || null, limit],
        );
        return {
          eventos: rows.map((r) => ({
            id: r.event_id,
            source: '/services/alojamientos',
            specversion: '1.0',
            type: r.type,
            time: new Date(r.occurred_at).toISOString(),
            sequence: Number(r.sequence),
            subject: r.subject,
            datacontenttype: 'application/json',
            correlationid: r.correlation_id,
            data: r.data,
          })),
          next_after: rows.length ? Number(rows[rows.length - 1].sequence) : after,
          has_more: rows.length === limit,
        };
      }
      if (action === 'transition')
        return tx(async (t) => {
          await t('SELECT 1 FROM orders WHERE id=$1 FOR UPDATE', [b.orderId]);
          const o = await get(t, 'order:' + b.orderId);
          if (!o || o.estado !== b.expected)
            fail(409, 'INVALID_STATE_TRANSITION', 'Transición inválida');
          o.estado = b.state;
          Object.assign(o, b.fields || {});
          await saveOrder(t, o);
          await event(
            t,
            o,
            b.state === 'CHECKED_IN'
              ? 'alojamiento.checkin.completado'
              : 'alojamiento.checkout.completado',
            c,
          );
          return view(o);
        });
      if (action !== 'create' && action !== 'cancel')
        fail(404, 'NOT_FOUND', 'Operación de órdenes inexistente');
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.key || '')
      )
        fail(400, 'VALIDATION_FAILED', 'Idempotency-Key UUID v4 requerido');
      if (b.body.idempotency_key && b.body.idempotency_key !== b.key)
        fail(422, 'VALIDATION_FAILED', 'Clave de cuerpo distinta de cabecera');
      const existingOrder = action === 'cancel' ? await resolve(b.ref, c.actor) : null,
        target = existingOrder?.orderId || 'create',
        client = c.actor.sub,
        key = b.key,
        fingerprint = hash({ action, target, body: b.body });
      const claimed = await tx(async (t) => {
        const inserted = await t(
          "INSERT INTO idempotency_requests(client_id,key,operation,target,request_hash,state) VALUES($1,$2,$3,$4,$5,'IN_PROGRESS') ON CONFLICT DO NOTHING RETURNING key",
          [client, key, action === 'create' ? 'CREATE_ORDER' : 'CANCEL_ORDER', target, fingerprint],
        );
        const row = (
          await t('SELECT * FROM idempotency_requests WHERE client_id=$1 AND key=$2 FOR UPDATE', [
            client,
            key,
          ])
        )[0];
        if (row.request_hash !== fingerprint)
          fail(422, 'IDEMPOTENCY_KEY_REUSED', 'Clave reutilizada con otro cuerpo');
        if (row.state === 'COMPLETED')
          return { status: row.response_status, body: row.response_body, replayed: true };
        if (!inserted.length)
          fail(409, 'IDEMPOTENCY_IN_PROGRESS', 'Operación en curso', { retry_after_seconds: 1 });
        return null;
      });
      if (claimed) return claimed;
      const intent = {
        client,
        key,
        action,
        orderId: existingOrder?.orderId || uuid(),
        operationId: uuid(),
        response: null,
      };
      const intentKey = 'intent:' + hash(client + ':' + key);
    await tx(t=>put(t,intentKey,'intent',intent));
      try {
        const body = b.body;
        if (action === 'create') {
          const guest = body.huespedTitular || {
            nombreCompleto: body.customer_contact?.full_name,
            tipoDocumento: body.customer_contact?.document_type,
            identificacion: body.customer_contact?.document_id,
            email: body.customer_contact?.email,
            telefono: body.customer_contact?.phone,
          };
          if (!documentValid(guest.tipoDocumento, guest.identificacion))
            fail(422, 'INVALID_DOCUMENT', 'Documento inválido');
          const guestClient=body.client_id
            ?await rpc('ms_clients','getById',{id:body.client_id},c)
            :await rpc('ms_clients','ensure',{nombre:guest.nombreCompleto,email:guest.email,identificacion:guest.identificacion,telefono:guest.telefono},c);
          if(guestClient.email!==guest.email?.trim().toLowerCase()||guestClient.identificacion!==guest.identificacion?.trim().toUpperCase())fail(409,'CONFLICT','client_id no corresponde al titular de la reserva');
          const p = await rpc('ms_pricing', 'calculate', body, c),
            hotel = await rpc('ms_catalog', 'detail', { hotel: body.alojamientoId }, c);
          if (body.totalPagar !== p.breakdown.totalPagar)
            fail(409, 'PRICE_MISMATCH', 'Total no coincide exactamente');
          const code = uuid().replace(/-/g, '').slice(0, 20).toUpperCase(),
            now = new Date().toISOString(),
            o = {
              orderId: intent.orderId,
              external_order_id: 'ORD-HTL-' + code,
              externalOrderId: 'ORD-HTL-' + code,
              codigoReserva: 'BK-HOTEL-' + code,
              estado: 'PENDING',
              alojamientoId: p.r.hotel,
              alojamientoNombre: hotel.nombre,
              tipoHabitacionCodigo: p.r.type,
              tipoHabitacion: 'Suite Deluxe',
              planTarifaCodigo: p.r.plan,
              cantidadHabitaciones: p.r.quantity,
              ocupantes: p.r.occupants,
              regimen: p.r.regime,
              modeloPago: p.plan.payment_model,
              checkinFecha: p.r.start,
              checkoutFecha: p.r.end,
              noches: p.days.length,
              total: p.breakdown.totalPagar,
              currency: 'USD',
              huespedTitular: guest,
              desgloseFiscal: {
                subtotal: p.breakdown.subtotal,
                ivaPorcentaje: p.breakdown.ivaPorcentaje,
                ivaValor: p.breakdown.ivaValor,
                tasaMunicipal: p.breakdown.tasaMunicipal,
                descuentoCombo: p.breakdown.descuentoCombo,
                total: p.breakdown.totalPagar,
                impuestos: p.breakdown.impuestos,
              },
              checkinHabilitadoDesde: instant(p.r.start).toISOString(),
              earlyCheckinAutorizado: false,
              createdAt: now,
              clientId: client,
              guest_client_id: guestClient.client_id,
              politicaCancelacionAplicable: {
                esReembolsable: p.plan.refundable,
                reembolso100HastaFecha: new Date(
                  instant(p.r.start).getTime() - p.plan.cancellation_hours * 3600000,
                ).toISOString(),
              },
              ...(body.saga_id ? { saga_id: body.saga_id } : {}),
              ...(body.payment_reference ? { payment_reference: body.payment_reference } : {}),
              ...(body.cotizacionId ? { cotizacionId: body.cotizacionId } : {}),
            };
          await tx(async (t) => {
            await t(
              'INSERT INTO orders(id,hotel_id,external_order_id,booking_code,customer_subject,client_id,saga_id,type_code,plan_code,hotel_name,room_type_name,start_date,end_date,quantity,adults,children,state,subtotal,vat_value,municipal_fee,discount,total,regime,payment_model,cancellation_snapshot,tax_collection,vat_percent) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)',
              [
                o.orderId,
                o.alojamientoId,
                o.external_order_id,
                o.codigoReserva,
                client,
                client,
                o.saga_id || null,
                p.r.type,
                p.r.plan,
                hotel.nombre,
                o.tipoHabitacion,
                p.r.start,
                p.r.end,
                p.r.quantity,
                p.r.occupants.adultos,
                p.r.occupants.ninos || 0,
                'PENDING',
                p.breakdown.subtotal,
                p.breakdown.ivaValor,
                p.breakdown.tasaMunicipal,
                p.breakdown.descuentoCombo,
                o.total,
                p.r.regime,
                p.plan.payment_model,
                o.politicaCancelacionAplicable,
                p.breakdown.ivaPorcentaje===0?'BOOKING':'HOTEL',
                p.breakdown.ivaPorcentaje,
              ],
            );
            await t(
              'INSERT INTO order_guests(order_id,is_primary,full_name,document_type,document_value,email,phone) VALUES($1,true,$2,$3,$4,$5,$6)',
              [
                o.orderId,
                guest.nombreCompleto,
                guest.tipoDocumento,
                guest.identificacion,
                guest.email,
                guest.telefono,
              ],
            );
            for (const line of p.breakdown.nochesDetalle)
              await t('INSERT INTO order_nights(order_id,night,price) VALUES($1,$2,$3)', [
                o.orderId,
                line.fecha,
                line.precio,
              ]);
            await put(t, 'order:' + o.orderId, 'order', o);
            await t(
              "INSERT INTO inventory_decisions(operation_id,order_id,action,decision) VALUES($1,$2,'CREATE','UNDECIDED')",
              [intent.operationId, o.orderId],
            );
            await t('UPDATE idempotency_requests SET order_id=$3 WHERE client_id=$1 AND key=$2', [
              client,
              key,
              o.orderId,
            ]);
            await put(t, intentKey, 'intent', intent);
          });
          const allocation = await rpc(
            'ms_inventory',
            'prepare',
            { ...p.r, orderId: o.orderId, operationId: intent.operationId },
            c,
          );
          o.allocationId = allocation.allocationId;
          o.estado = 'CONFIRMED';
          intent.response = view(o);
          await tx(async (t) => {
            await t(
              "UPDATE inventory_decisions SET decision='COMMIT',allocation_id=$2,updated_at=now() WHERE operation_id=$1",
              [intent.operationId, o.allocationId],
            );
            await saveOrder(t, o);
            await put(t, intentKey, 'intent', intent);
            await event(t, o, 'alojamiento.reserva.confirmada', c);
          });
          return await finish(intent, c);
        }
        if (existingOrder.estado === 'CANCELLED')
          return complete(intent, 200, { ...existingOrder.cancelResponse, yaCancelada: true });
        if (!['CONFIRMED', 'PENDING'].includes(existingOrder.estado))
          fail(409, 'INVALID_STATE_TRANSITION', 'No se puede cancelar');
        if (body.solicitadoPor === 'SAGA_ORCHESTRATOR' && !c.actor.roles?.includes('SERVICE'))
          fail(403, 'FORBIDDEN', 'Compensación solo de Saga');
        const saga = body.solicitadoPor === 'SAGA_ORCHESTRATOR',
          percent =
            saga ||
            (existingOrder.politicaCancelacionAplicable.esReembolsable &&
              Date.now() <=
                Date.parse(existingOrder.politicaCancelacionAplicable.reembolso100HastaFecha))
              ? 100
              : 0,
          refund = money(new Decimal(existingOrder.total).times(percent).div(100));
        const response = {
          orderId: existingOrder.orderId,
          external_order_id: existingOrder.external_order_id,
          estado: 'CANCELLED',
          refundStatus: saga ? 'COMPENSATED' : percent ? 'REFUNDED' : 'NO_REFUND',
          codigoReembolso: 'REF-HTL-' + String(Math.floor(Math.random() * 900000000) + 100000000),
          porcentajeReembolso: percent,
          montoReembolsado: refund,
          penalidad: money(new Decimal(existingOrder.total).minus(refund)),
          cuposRestaurados: true,
          yaCancelada: false,
          timestamp: new Date().toISOString(),
        };
        intent.response = response;
        await tx(async (t) => {
          await t('SELECT 1 FROM orders WHERE id=$1 FOR UPDATE', [existingOrder.orderId]);
          const fresh = await get(t, 'order:' + existingOrder.orderId);
          if (fresh.estado !== 'CONFIRMED' && fresh.estado !== 'PENDING')
            fail(409, 'INVALID_STATE_TRANSITION', 'La reserva cambió');
          fresh.estado = 'CANCELLED';
          fresh.cancelResponse = response;
          await saveOrder(t, fresh);
          await t(
            "INSERT INTO inventory_decisions(operation_id,order_id,action,decision) VALUES($1,$2,'CANCEL','COMMIT')",
            [intent.operationId, existingOrder.orderId],
          );
          await t(
            'INSERT INTO cancellations(order_id,requested_by,refund,reason) VALUES($1,$2,$3,$4)',
            [existingOrder.orderId, body.solicitadoPor || 'CLIENTE', refund, body.motivo || null],
          );
          await put(t, intentKey, 'intent', intent);
          await event(t, fresh, 'alojamiento.reserva.cancelada', c);
        });
        return await finish(intent, c);
      } catch (e) {
        const decision = (
          await q('SELECT decision FROM inventory_decisions WHERE operation_id=$1', [
            intent.operationId,
          ])
        )[0];
        if (decision?.decision === 'COMMIT') throw e;
        const status = e instanceof Problem ? e.status : 500,
          body = {
            type: 'about:blank',
            title: e instanceof Problem ? e.message : 'Error interno',
            status,
            detail: e instanceof Problem ? e.message : 'Fallo al procesar la compra',
            instance:
              '/api/v2/alojamientos/orders/' +
              (action === 'create' ? 'create' : target + '/cancel'),
            code: e instanceof Problem ? e.code : 'INTERNAL_ERROR',
            ...(e.extra || {}),
          };
        intent.error = { status, body };
        await tx((t) => put(t, intentKey, 'intent', intent));
        if (decision) {
          await q("UPDATE inventory_decisions SET decision='ABORT' WHERE operation_id=$1", [
            intent.operationId,
          ]);
          await rpc('ms_inventory', 'release', { orderId: intent.orderId }, c).catch(() => {});
          const o = await get(q, 'order:' + intent.orderId);
          if (o?.estado === 'PENDING') {
            o.estado = 'CANCELLED';
            await tx((t) => saveOrder(t, o));
          }
        }
        return complete(intent, status, body);
      }
    },
    { recover },
  );
};
