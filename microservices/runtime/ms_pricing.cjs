const { rpc, fail, nights, uuid, money, Decimal, hash, get, put, today } = require('./shared.cjs');
module.exports = async ({ q, tx }) => {
  if (process.env.SEED_DEMO === 'true' && !(await q('SELECT id FROM rate_plans LIMIT 1')).length)
    await q(
      "INSERT INTO rate_plans(hotel_id,type_code,code,name,regime,payment_model,base_occupancy,base_night_price,refundable,cancellation_hours,late_penalty_percent,is_default) VALUES('HTL-KAWSAY-001','SUITE_DELUXE','FLEX_BB','Flexible con desayuno','DESAYUNO_INCLUIDO','PREPAGO',2,120,true,48,100,true)",
    );
  const normalized = (b) => ({
    hotel: b.alojamientoId,
    type: b.tipoHabitacionCodigo,
    plan: b.planTarifaCodigo || 'FLEX_BB',
    start: b.fechaInicio,
    end: b.fechaFin,
    quantity: b.cantidadHabitaciones || 1,
    occupants: b.ocupantes || { adultos: 1, ninos: 0 },
    regime: b.regimenSeleccionado || 'DESAYUNO_INCLUIDO',
    currency: b.currency || 'USD',
  });
  async function agreement() {
    return (
      (await get(q, 'promotion')) || {
        tienda_id: process.env.NODE_ID || 'NODE_ALO_KAWSAY',
        vertical: 'alojamientos',
        permite_promociones: false,
        porcentaje_descuento_maximo: 0,
        destinos_habilitados: [],
      }
    );
  }
  async function calculate(b, c) {
    const r = normalized(b),
      days = nights(r.start, r.end);
    if (r.currency !== 'USD') fail(422, 'UNSUPPORTED_CURRENCY', 'Solo USD');
    const plan = (
      await q('SELECT * FROM rate_plans WHERE hotel_id=$1 AND type_code=$2 AND code=$3', [
        r.hotel,
        r.type,
        r.plan,
      ])
    )[0];
    if (!plan) fail(404, 'NOT_FOUND', 'Plan inexistente');
    const room = await rpc('ms_rooms', 'type', { hotel: r.hotel, type: r.type }, c);
    if (
      r.occupants.adultos > room.adult_capacity * r.quantity ||
      (r.occupants.ninos || 0) > room.child_capacity * r.quantity
    )
      fail(422, 'CAPACITY_EXCEEDED', 'Capacidad excedida');
    if (r.occupants.edadesNinos && r.occupants.edadesNinos.length !== (r.occupants.ninos || 0))
      fail(422, 'VALIDATION_FAILED', 'Edades incoherentes');
    if (r.regime !== plan.regime) fail(422, 'VALIDATION_FAILED', 'Régimen no corresponde al plan');
    let frozen;
    if (b.cotizacionId) {
      frozen = await get(q, 'quote:' + b.cotizacionId);
      if (!frozen || Date.parse(frozen.expires) <= Date.now())
        fail(409, 'QUOTE_EXPIRED', 'Cotización vencida');
      if (frozen.fingerprint !== hash(r))
        fail(422, 'VALIDATION_FAILED', 'La cotización no corresponde a la estancia');
      if(frozen.priceChannel&&frozen.priceChannel!==c.priceChannel)fail(409,'QUOTE_EXPIRED','Consulta una nueva cotizacion para este canal');
    }
    const rates = await q(
      'SELECT *,night::text AS date FROM nightly_rates WHERE hotel_id=$1 AND type_code=$2 AND plan_code=$3 AND night>=$4 AND night<=$5 ORDER BY night',
      [r.hotel, r.type, r.plan, r.start, r.end],
    );
    const arrival = rates.find((x) => x.date === r.start),
      departure = rates.find((x) => x.date === r.end);
    const restricted = (condition, restriction) => {
      if (condition)
        fail(422, 'RESTRICTION_VIOLATED', 'Restricción de tarifa', { restriccion: restriction });
    };
    restricted(arrival && days.length < arrival.min_stay, 'MIN_STAY');
    restricted(arrival && days.length > arrival.max_stay, 'MAX_STAY');
    restricted(arrival?.closed_arrival, 'CLOSED_TO_ARRIVAL');
    restricted(departure?.closed_departure, 'CLOSED_TO_DEPARTURE');
    restricted(
      arrival &&
        Date.parse(r.start + 'T14:00:00-05:00') - Date.now() < arrival.min_advance_hours * 3600000,
      'CUTOFF',
    );
    const lines = days.map((date) => {
      const rate = rates.find((x) => x.date === date);
      restricted(rate?.stop_sell, 'STOP_SELL');
      let price = new Decimal(rate?.price || plan.base_night_price).times(r.quantity);
      const extra = Math.max(0, r.occupants.adultos - plan.base_occupancy * r.quantity);
      price = price.plus(new Decimal(plan.extra_adult).times(extra));
      for (const age of r.occupants.edadesNinos || [])
        if (age > plan.free_child_max_age) price = price.plus(plan.child_supplement);
      return {
        fecha: date,
        precio:
          frozen?.breakdown.nochesDetalle.find((l) => l.fecha === date).precio || money(price),
      };
    });
    const centrallyCollected=process.env.BOOKING_TAX_COLLECTION==='central'&&c.priceChannel==='booking';
    const subtotal = money(lines.reduce((s, l) => s.plus(l.precio), new Decimal(0))),
      vatPercentage=frozen?.breakdown.ivaPorcentaje??(centrallyCollected?0:15),
      vat = frozen?.breakdown.ivaValor??money(new Decimal(subtotal).times(vatPercentage).div(100)),
      municipal = frozen?.breakdown.tasaMunicipal??money(centrallyCollected?0:days.length * r.quantity * 2);
    let discount = '0.00';
    if (b.paquete) {
      const a = await agreement();
      if (!a.permite_promociones) fail(422, 'PROMOTIONS_NOT_ALLOWED', 'Promociones deshabilitadas');
      const hotel = await rpc('ms_catalog', 'detail', { hotel: r.hotel }, c);
      if (
        b.paquete.descuentoPorcentaje > a.porcentaje_descuento_maximo ||
        (a.vigencia_hasta && a.vigencia_hasta < today()) ||
        (a.destinos_habilitados?.length && !a.destinos_habilitados.includes(hotel.destino))
      )
        fail(422, 'DISCOUNT_EXCEEDS_CONTRACT', 'Paquete fuera del acuerdo');
      discount = money(new Decimal(subtotal).times(b.paquete.descuentoPorcentaje).div(100));
      if (discount !== b.paquete.descuentoMonto)
        fail(422, 'VALIDATION_FAILED', 'Descuento incoherente');
    }
    const total = money(new Decimal(subtotal).plus(vat).plus(municipal).minus(discount)),
      breakdown = {
        precioNoche: money(new Decimal(lines[0].precio).div(r.quantity)),
        subtotal,
        ivaPorcentaje: vatPercentage,
        ivaValor: vat,
        iva15Pct: vat,
        tasaMunicipal: municipal,
        descuentoCombo: discount,
        totalPagar: total,
        nochesDetalle: lines,
        impuestos: [
          { codigo: 'IVA', monto: vat, porcentaje: vatPercentage, incluidoEnPrecio: false },
          { codigo: 'TASA_MUNICIPAL', monto: municipal, incluidoEnPrecio: false },
        ],
      };
    return { r, plan, breakdown, days };
  }
  return async (action, b, c = {}) => {
    if(action==='setBase'){
      if(typeof b.price!=='string'||!/^(?:0|[1-9]\d{0,8})\.\d{2}$/.test(b.price)||Number(b.price)<=0)fail(400,'VALIDATION_FAILED','Precio Money positivo requerido');
      const rows=await q("UPDATE rate_plans SET base_night_price=$2 WHERE hotel_id=$1 AND code='FLEX_BB' RETURNING id",[b.hotel,b.price]);if(!rows.length)fail(404,'NOT_FOUND','Tarifa inexistente');return {updated:true};
    }
    if(action==='provision')return tx(async t=>{
      if(!/^HTL-KAWSAY-[A-F0-9]{16}$/.test(b.hotel||'')||b.type!=='SUITE_DELUXE'||typeof b.price!=='string'||! /^(?:0|[1-9]\d{0,8})\.\d{2}$/.test(b.price)||Number(b.price)<=0||!Number.isInteger(b.adults)||b.adults<1||b.adults>20)fail(400,'VALIDATION_FAILED','Tarifa invalida');
      await t("INSERT INTO rate_plans(hotel_id,type_code,code,name,regime,payment_model,base_occupancy,base_night_price,refundable,cancellation_hours,late_penalty_percent,is_default) VALUES($1,$2,'FLEX_BB','Flexible con desayuno','DESAYUNO_INCLUIDO','PREPAGO',$3,$4,true,48,100,true) ON CONFLICT(hotel_id,type_code,code) DO NOTHING",[b.hotel,b.type,b.adults,b.price]);
      const plan=(await t("SELECT base_night_price::text AS price,base_occupancy FROM rate_plans WHERE hotel_id=$1 AND type_code=$2 AND code='FLEX_BB'",[b.hotel,b.type]))[0];
      if(money(plan.price)!==b.price||plan.base_occupancy!==b.adults)fail(409,'CONFLICT','Tarifa ya configurada con otros valores');
      return {hotel:b.hotel,price:money(plan.price)};
    });
    if (action === 'promotion') return agreement();
    if (action === 'setPromotion') {
      if (
        (!b.permite_promociones && b.porcentaje_descuento_maximo !== 0) ||
        (b.vigencia_hasta && b.vigencia_hasta < today())
      )
        fail(422, 'VALIDATION_FAILED', 'Contrato de promociones inválido');
      return tx((t) =>
        put(t, 'promotion', 'promotion', {
          ...b,
          tienda_id: process.env.NODE_ID || 'NODE_ALO_KAWSAY',
          vertical: 'alojamientos',
          updated_at: new Date().toISOString(),
        }),
      );
    }
    if (action === 'plans') {
      return {
        plans: (
          await q('SELECT * FROM rate_plans WHERE hotel_id=$1 AND type_code=$2', [b.hotel, b.type])
        ).map((p) => ({
          codigo: p.code,
          nombre: p.name,
          regimen: p.regime,
          modeloPago: p.payment_model,
          politicaCancelacion: {
            esReembolsable: p.refundable,
            horasLimiteCancelacion: p.cancellation_hours,
            penalidadFueraDeVentanaPorcentaje: Number(p.late_penalty_percent),
          },
          ocupacionBase: p.base_occupancy,
          precioBaseNoche: money(p.base_night_price),
          suplementoAdultoExtra: money(p.extra_adult),
          politicaNinos: {
            edadMaximaGratis: p.free_child_max_age,
            suplementoNino: money(p.child_supplement),
          },
          impuestosIncluidos: false,
          esPlanPorDefecto: p.is_default,
        })),
      };
    }
    if (action === 'calculate') return calculate(b, c);
    if (action === 'quote') {
      const p = await calculate(b, c),
        stock = await rpc('ms_inventory', 'availability', p.r, c),
        id = uuid(),
        expires = new Date(Date.now() + 1800000).toISOString();
      if (stock.remaining >= p.r.quantity)
        await tx(async (t) => {
          await t(
            'INSERT INTO quotes(id,hotel_id,type_code,plan_code,request_fingerprint,start_date,end_date,quantity,pricing_snapshot,subtotal,vat_value,municipal_fee,discount,total,created_at,expires_at,tax_collection) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)',
            [
              id,
              p.r.hotel,
              p.r.type,
              p.r.plan,
              hash(p.r),
              p.r.start,
              p.r.end,
              p.r.quantity,
              p.breakdown,
              p.breakdown.subtotal,
              p.breakdown.ivaValor,
              p.breakdown.tasaMunicipal,
              p.breakdown.descuentoCombo,
              p.breakdown.totalPagar,
              new Date(Date.parse(expires) - 1800000),
              expires,
              p.breakdown.ivaPorcentaje===0?'BOOKING':'HOTEL',
            ],
          );
          for (const line of p.breakdown.nochesDetalle)
            await t('INSERT INTO quote_nights(quote_id,night,price) VALUES($1,$2,$3)', [
              id,
              line.fecha,
              line.precio,
            ]);
          await put(t, 'quote:' + id, 'quote', {
            id,
            expires,
            fingerprint: hash(p.r),
            breakdown: p.breakdown,
            ...(c.priceChannel?{priceChannel:c.priceChannel}:{}),
          });
        });
      return {
        alojamientoId: p.r.hotel,
        tipoHabitacionCodigo: p.r.type,
        planTarifaCodigo: p.r.plan,
        currency: 'USD',
        modeloPago: p.plan.payment_model,
        politicaCancelacion: {
          esReembolsable: p.plan.refundable,
          horasLimiteCancelacion: p.plan.cancellation_hours,
          penalidadFueraDeVentanaPorcentaje: Number(p.plan.late_penalty_percent),
        },
        estaDisponible: stock.remaining >= p.r.quantity,
        habitacionesRemanentes: stock.remaining,
        nochesEstancia: p.days.length,
        desglosePrecio: p.breakdown,
        precioTotalCotizado: p.breakdown.totalPagar,
        ...(stock.remaining >= p.r.quantity
          ? { cotizacionId: id, tarifaValidaHasta: expires }
          : {}),
      };
    }
    fail(404, 'NOT_FOUND', 'Operación de precios inexistente');
  };
};
