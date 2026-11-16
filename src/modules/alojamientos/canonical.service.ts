import { Injectable, OnModuleDestroy, OnModuleInit, OnApplicationBootstrap } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { randomBytes, timingSafeEqual } from 'crypto';
import { sign, verify } from 'jsonwebtoken';
import Decimal from 'decimal.js';
import * as amqp from 'amqplib';
import { Database } from './database';
import { AlojamientosService } from './alojamientos.service';
import {
  CanonicalProblem,
  dates,
  digest,
  localInstant,
  localToday,
  money,
  page,
  problem,
  uid,
  uuidV4,
  validDocument,
} from './canonical-contract';

@Injectable()
export class CanonicalService implements OnModuleInit, OnModuleDestroy, OnApplicationBootstrap {
  enabled = process.env.CANONICAL_API_ENABLED === 'true';
  private timer: any;
  private running = false;
  private stopping = false;
  private workerId = uid();
  private connection: any;
  private channel: any;
  stockDegraded = false;
  constructor(
    readonly database: Database,
    readonly legacy: AlojamientosService,
  ) {}
  async onModuleInit() {
    if (!this.enabled) return;
    this.legacy.canonicalOverlap = async (em, hotelId, start, end) => {
      const records = await this.records(em, 'order');
      return (
        records.some(
          (o) =>
            o.alojamientoId === 'HTL-KAWSAY-' + String(hotelId).padStart(4, '0') &&
            o.estado !== 'CANCELLED' &&
            o.checkinFecha < end &&
            o.checkoutFecha > start,
        ) ||
        (await this.records(em, 'block')).some(
          (b) =>
            b.hotel === 'HTL-KAWSAY-' + String(hotelId).padStart(4, '0') &&
            b.active &&
            b.start < end &&
            b.end > start,
        )
      );
    };
    this.legacy.canonicalStock = async (em, h, days, reason) => {
      await this.stock(em, h, days, reason, uid());
    };
    if (
      !process.env.API_KEY ||
      process.env.API_KEY.length < 24 ||
      !process.env.OAUTH_CLIENT_ID ||
      !process.env.OAUTH_CLIENT_SECRET ||
      process.env.OAUTH_CLIENT_SECRET.length < 24 ||
      !process.env.OAUTH_JWT_SECRET ||
      process.env.OAUTH_JWT_SECRET.length < 32
    )
      throw Error(
        'API v2 exige API_KEY, OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET y OAUTH_JWT_SECRET seguros',
      );
    await this.database.ready();
    try {
      await this.database.db.manager.count('canonical_records');
    } catch {
      throw Error('Aplicar migración 008_integracion_canonica antes de habilitar API v2');
    }
    if (process.env.STOCK_CHANNELS) {
      if (!process.env.NODE_ID) throw Error('Configura NODE_ID para stock');
      for (const c of this.channels())
        if (!['rest', 'rabbitmq'].includes(c)) throw Error('STOCK_CHANNELS admite rest,rabbitmq');
    }
    this.timer = setInterval(
      () =>
        void this.flushStock().catch(() => console.warn('Stock pendiente; reintento programado')),
      Number(process.env.STOCK_POLL_MS) || 2000,
    );
    this.timer.unref();
  }
  async onApplicationBootstrap() {
    if (!this.enabled || !this.channels().length) return;
    const count = Number(process.env.STOCK_INITIAL_DAYS ?? 30);
    if (!Number.isInteger(count) || count < 0 || count > 30)
      throw Error('STOCK_INITIAL_DAYS debe ser 0..30');
    if (!count) return;
    const start = localToday(),
      end = new Date(Date.parse(start) + count * 86400000).toISOString().slice(0, 10);
    await this.database.transaction(async (em) => {
      for (const h of await this.hotels()) {
        const missing = [];
        for (const date of dates(start, end, true))
          if (!(await this.get(em, 'stock:' + this.code(h) + ':SUITE_DELUXE:' + date)))
            missing.push(date);
        await this.stock(em, h, missing, 'INVENTORY_LOADED', uid());
      }
    });
  }
  async onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    while (this.running) await new Promise((r) => setTimeout(r, 20));
    await this.connection?.close().catch(() => {});
  }
  channels() {
    return (process.env.STOCK_CHANNELS || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  }
  async records(em: EntityManager, kind: string) {
    return (await em.findBy<any>('canonical_records', { kind })).map((r) => r.data);
  }
  async get(em: EntityManager, id: string) {
    return (await em.findOneBy<any>('canonical_records', { id }))?.data;
  }
  async put(em: EntityManager, kind: string, id: string, data: any) {
    await em.save('canonical_records', { id, kind, data });
    return data;
  }
  private secure(a: string, b: string) {
    const x = Buffer.from(a || ''),
      y = Buffer.from(b || '');
    return x.length === y.length && timingSafeEqual(x, y);
  }
  token(body: any, authorization?: string) {
    let id = body.client_id,
      secret = body.client_secret;
    if (authorization?.startsWith('Basic ')) {
      const text = Buffer.from(authorization.slice(6), 'base64').toString();
      const i = text.indexOf(':');
      id = text.slice(0, i);
      secret = text.slice(i + 1);
    }
    if (body.grant_type !== 'client_credentials')
      problem(400, 'VALIDATION_FAILED', 'grant_type debe ser client_credentials');
    if (
      !this.secure(id, process.env.OAUTH_CLIENT_ID) ||
      !this.secure(secret, process.env.OAUTH_CLIENT_SECRET)
    )
      problem(401, 'UNAUTHORIZED', 'Credenciales de cliente inválidas');
    const allowed = (
      process.env.OAUTH_SCOPES ||
      'alojamientos:book alojamientos:cancel alojamientos:read alojamientos:inventory alojamientos:checkin alojamientos:admin'
    ).split(' ');
    const scopes = body.scope ? body.scope.split(' ').filter(Boolean) : allowed;
    if (scopes.some((s) => !allowed.includes(s)))
      problem(403, 'INSUFFICIENT_SCOPE', 'Scope no autorizado');
    return {
      access_token: sign(
        { scope: scopes.join(' '), roles: ['SERVICE'] },
        process.env.OAUTH_JWT_SECRET,
        {
          algorithm: 'HS256',
          subject: id,
          issuer: process.env.OAUTH_ISSUER || 'kawsay-estancias',
          audience: 'alojamientos',
          expiresIn: 900,
        },
      ),
      token_type: 'Bearer',
      expires_in: 900,
      scope: scopes.join(' '),
    };
  }
  auth(req: any, scope: string) {
    if (req.headers['x-api-key']) {
      if (!this.secure(req.headers['x-api-key'], process.env.API_KEY))
        problem(401, 'UNAUTHORIZED', 'API key inválida');
      return {
        sub: 'api-key-booking',
        roles: ['SERVICE'],
        scope:
          'alojamientos:book alojamientos:cancel alojamientos:read alojamientos:inventory alojamientos:checkin alojamientos:admin',
      };
    }
    let claims: any;
    try {
      claims = verify(
        (req.headers.authorization || '').replace(/^Bearer /, ''),
        process.env.OAUTH_JWT_SECRET,
        {
          algorithms: ['HS256'],
          issuer: process.env.OAUTH_ISSUER || 'kawsay-estancias',
          audience: 'alojamientos',
        },
      );
    } catch {
      problem(401, 'UNAUTHORIZED', 'Token de integración requerido');
    }
    if (scope && !claims.scope?.split(' ').includes(scope))
      problem(403, 'INSUFFICIENT_SCOPE', 'Scope insuficiente', { scopes_requeridos: [scope] });
    return claims;
  }
  code(h: any) {
    return 'HTL-KAWSAY-' + String(h.id).padStart(4, '0');
  }
  async hotels() {
    return this.legacy.catalog();
  }
  async hotel(code: string) {
    const h = (await this.hotels()).find((h) => this.code(h) === code);
    if (!h) problem(404, 'NOT_FOUND', 'Alojamiento inexistente');
    return h;
  }
  plan(h: any) {
    return {
      codigo: 'FLEX_BB',
      nombre: 'Flexible',
      regimen: 'DESAYUNO_INCLUIDO',
      modeloPago: 'PREPAGO',
      politicaCancelacion: {
        esReembolsable: true,
        horasLimiteCancelacion: 48,
        penalidadFueraDeVentanaPorcentaje: 100,
      },
      ocupacionBase: 2,
      precioBaseNoche: money(h.precioPorNoche),
      suplementoAdultoExtra: '0.00',
      politicaNinos: { edadMaximaGratis: 17, suplementoNino: '0.00' },
      impuestosIncluidos: false,
      esPlanPorDefecto: true,
    };
  }
  async card(h: any) {
    const agreement = await this.promotion(this.database.db.manager);
    const enabled =
      agreement.permite_promociones &&
      (!agreement.vigencia_hasta || agreement.vigencia_hasta >= localToday()) &&
      (!agreement.destinos_habilitados?.length ||
        agreement.destinos_habilitados.includes(h.destino));
    return {
      id: this.code(h),
      nombre: h.nombre,
      destino: h.destino,
      direccion: h.direccion,
      tipoPropiedad: 'HOTEL',
      estrellas: 4,
      scoreCalificacion: h.score || 0,
      totalResenas: h.reviews.length,
      precioPorNoche: money(h.precioPorNoche),
      moneda: 'USD',
      permitePaquete: enabled,
      descuentoMaximo: enabled ? agreement.porcentaje_descuento_maximo : 0,
      checkInPermitidoDesde: '14:00',
      checkOutHoraMaxima: '11:00',
      amenidades: h.facilities,
      fotos: h.photos.map((p) => p.url).slice(0, 20),
      actualizadoEn: h.updatedAt,
    };
  }
  async detail(code: string) {
    const h = await this.hotel(code);
    return {
      ...(await this.card(h)),
      descripcion: h.descripcion,
      zonaHoraria: 'America/Guayaquil',
      galeriaFotos: h.photos.map((p) => p.url),
      proveedor: { id: process.env.NODE_ID || 'NODE_ALO_KAWSAY', nombre: 'Kawsay Estancias' },
    };
  }
  async rooms(code: string) {
    const h = await this.hotel(code);
    return {
      alojamientoId: code,
      alojamientoNombre: h.nombre,
      habitaciones: [
        {
          codigo: 'SUITE_DELUXE',
          nombre: 'Habitación estándar',
          capacidadAdultos: h.capacidadAdultos,
          capacidadNinos: h.capacidadNinos,
          precioBaseNoche: money(h.precioPorNoche),
          habitacionesTotales: h.habitaciones,
          planesTarifa: [this.plan(h)],
        },
      ],
    };
  }
  async catalog(query: any) {
    let hotels = await this.hotels();
    if (query.destino || query.ciudad)
      hotels = hotels.filter((h) =>
        h.destino.toLowerCase().includes(String(query.destino || query.ciudad).toLowerCase()),
      );
    if (query.actualizadoDesde)
      hotels = hotels.filter((h) => h.updatedAt >= query.actualizadoDesde);
    return page(await Promise.all(hotels.map((h) => this.card(h))), query);
  }
  async free(em: EntityManager, h: any, date: string) {
    const code = this.code(h),
      orders = await this.records(em, 'order'),
      blocks = await this.records(em, 'block');
    const legacy = await em.findBy<any>('orders', { accommodationId: h.id, status: 'CONFIRMED' });
    if (legacy.some((o) => o.checkin <= date && o.checkout > date)) return 0;
    const calendar = await em.findOneBy<any>('calendario_tarifas', {
      alojamiento_id: h.id,
      fecha: date,
    });
    const total = calendar?.cerrado ? 0 : (calendar?.cupo ?? h.habitaciones);
    const used = orders
      .filter(
        (o) =>
          o.alojamientoId === code &&
          o.estado !== 'CANCELLED' &&
          o.checkinFecha <= date &&
          o.checkoutFecha > date,
      )
      .reduce((s, o) => s + o.cantidadHabitaciones, 0);
    const blocked = blocks
      .filter((b) => b.hotel === code && b.active && b.start <= date && b.end > date)
      .reduce((s, b) => s + b.quantity, 0);
    return Math.max(0, total - used - blocked);
  }
  private request(b: any) {
    return {
      hotel: b.alojamientoId,
      type: b.tipoHabitacionCodigo,
      plan: b.planTarifaCodigo || 'FLEX_BB',
      start: b.fechaInicio,
      end: b.fechaFin,
      quantity: b.cantidadHabitaciones || 1,
      occupants: b.ocupantes || { adultos: 1, ninos: 0 },
      regime: b.regimenSeleccionado || 'DESAYUNO_INCLUIDO',
      currency: b.currency || 'USD',
    };
  }
  async price(em: EntityManager, b: any, h: any, frozen?: any) {
    const r = this.request(b),
      days = dates(r.start, r.end);
    if (r.type !== 'SUITE_DELUXE' || r.plan !== 'FLEX_BB')
      problem(404, 'NOT_FOUND', 'Tipo o plan inexistente');
    if (r.currency !== 'USD') problem(422, 'UNSUPPORTED_CURRENCY', 'Solo USD');
    if (r.regime !== 'DESAYUNO_INCLUIDO')
      problem(422, 'VALIDATION_FAILED', 'Régimen no disponible en este plan');
    if (
      r.occupants.adultos > h.capacidadAdultos * r.quantity ||
      (r.occupants.ninos || 0) > h.capacidadNinos * r.quantity
    )
      problem(422, 'CAPACITY_EXCEEDED', 'Capacidad insuficiente');
    if (r.occupants.edadesNinos && r.occupants.edadesNinos.length !== (r.occupants.ninos || 0))
      problem(422, 'VALIDATION_FAILED', 'Edades de niños incoherentes');
    const lines = [];
    let min = Infinity;
    for (const date of days) {
      const calendar = await em.findOneBy<any>('calendario_tarifas', {
        alojamiento_id: h.id,
        fecha: date,
      });
      if (calendar?.cerrado)
        problem(422, 'RESTRICTION_VIOLATED', 'Venta cerrada', { restriccion: 'STOP_SELL' });
      lines.push({
        fecha: date,
        precio:
          frozen?.nochesDetalle?.find((l) => l.fecha === date)?.precio ??
          money(new Decimal(calendar?.precio ?? h.precioPorNoche).times(r.quantity)),
      });
      min = Math.min(min, await this.free(em, h, date));
    }
    const subtotal = money(lines.reduce((s, l) => s.plus(l.precio), new Decimal(0))),
      vat = money(new Decimal(subtotal).times('0.15')),
      municipal = money(days.length * r.quantity * 2);
    let discount = '0.00';
    if (b.paquete) {
      const agreement = await this.promotion(em);
      if (!agreement.permite_promociones)
        problem(422, 'PROMOTIONS_NOT_ALLOWED', 'Promociones no habilitadas');
      if (
        (agreement.vigencia_hasta && agreement.vigencia_hasta < localToday()) ||
        (agreement.destinos_habilitados?.length &&
          !agreement.destinos_habilitados.includes(h.destino)) ||
        b.paquete.descuentoPorcentaje > agreement.porcentaje_descuento_maximo
      )
        problem(422, 'DISCOUNT_EXCEEDS_CONTRACT', 'Descuento fuera del acuerdo');
      discount = money(new Decimal(subtotal).times(b.paquete.descuentoPorcentaje).div(100));
      if (discount !== b.paquete.descuentoMonto)
        problem(422, 'VALIDATION_FAILED', 'Descuento incoherente');
    }
    const total = money(new Decimal(subtotal).plus(vat).plus(municipal).minus(discount));
    return {
      r,
      days,
      remaining: min,
      breakdown: {
        precioNoche: money(new Decimal(lines[0].precio).div(r.quantity)),
        subtotal,
        ivaPorcentaje: 15,
        ivaValor: vat,
        iva15Pct: vat,
        tasaMunicipal: municipal,
        descuentoCombo: discount,
        totalPagar: total,
        nochesDetalle: lines,
        impuestos: [
          { codigo: 'IVA', monto: vat, porcentaje: 15, incluidoEnPrecio: false },
          { codigo: 'TASA_MUNICIPAL', monto: municipal, incluidoEnPrecio: false },
        ],
      },
    };
  }
  async quote(b: any) {
    const h = await this.hotel(b.alojamientoId);
    return this.database.transaction(async (em) => {
      const p = await this.price(em, b, h),
        id = uid(),
        expires = new Date(Date.now() + 1800000).toISOString();
      if (p.remaining >= p.r.quantity)
        await this.put(em, 'quote', 'quote:' + id, {
          id,
          request: this.request(b),
          breakdown: p.breakdown,
          expires,
        });
      return {
        alojamientoId: b.alojamientoId,
        tipoHabitacionCodigo: p.r.type,
        planTarifaCodigo: p.r.plan,
        modeloPago: 'PREPAGO',
        currency: 'USD',
        estaDisponible: p.remaining >= p.r.quantity,
        habitacionesRemanentes: p.remaining,
        nochesEstancia: p.days.length,
        desglosePrecio: p.breakdown,
        precioTotalCotizado: p.breakdown.totalPagar,
        ...(p.remaining >= p.r.quantity ? { cotizacionId: id, tarifaValidaHasta: expires } : {}),
        politicaCancelacion: this.plan(h).politicaCancelacion,
      };
    });
  }
  async search(b: any) {
    dates(b.fechaInicio, b.fechaFin);
    let data = [];
    for (const h of await this.hotels()) {
      if (
        !h.destino.toLowerCase().includes(b.destino.toLowerCase()) ||
        b.estrellasMinimas > 4 ||
        (b.permitePaquete === true && !(await this.card(h)).permitePaquete) ||
        b.amenidadesDeseadas?.some((a) => !h.facilities.includes(a))
      )
        continue;
      const result = await this.quote({
        alojamientoId: this.code(h),
        tipoHabitacionCodigo: 'SUITE_DELUXE',
        fechaInicio: b.fechaInicio,
        fechaFin: b.fechaFin,
        cantidadHabitaciones: b.habitaciones || 1,
        ocupantes: {
          adultos: b.adultos,
          ninos: b.ninos || 0,
          ...(b.edadesNinos ? { edadesNinos: b.edadesNinos } : {}),
        },
        currency: b.currency,
        regimenSeleccionado: b.regimen,
      });
      if (
        result.estaDisponible &&
        (!b.precioMaximo || new Decimal(result.precioTotalCotizado).lte(b.precioMaximo))
      )
        data.push({ ...(await this.card(h)), precioTotalEstancia: result.precioTotalCotizado });
    }
    data = data.slice(0, 50);
    return { request_id: uid(), ...page(data, { limit: 50 }) };
  }
  async resolve(em: EntityManager, ref: string, actor: any) {
    const order = (await this.records(em, 'order')).find((o) =>
      [o.orderId, o.external_order_id, o.codigoReserva].includes(ref),
    );
    if (!order) problem(404, 'NOT_FOUND', 'Reserva inexistente');
    if (
      order.clientId !== actor.sub &&
      !actor.roles?.includes('SERVICE') &&
      !actor.roles?.includes('ADMIN')
    )
      problem(403, 'FORBIDDEN', 'Reserva ajena');
    return order;
  }
  async event(em: EntityManager, type: string, subject: string, data: any, correlation: string) {
    const counter = (await this.get(em, 'feed-counter')) || { value: 0 };
    counter.value++;
    await this.put(em, 'meta', 'feed-counter', counter);
    await this.put(em, 'event', 'event:' + String(counter.value).padStart(16, '0'), {
      id: uid(),
      source: '/services/alojamientos',
      specversion: '1.0',
      type,
      time: new Date().toISOString(),
      sequence: counter.value,
      subject,
      datacontenttype: 'application/json',
      correlationid: correlation,
      data,
    });
  }
  async stock(em: EntityManager, h: any, days: string[], reason: string, correlation: string) {
    for (const date of days) {
      const key = this.code(h) + ':SUITE_DELUXE:' + date,
        previous = (await this.get(em, 'stock:' + key)) || { version: 0 };
      const available = await this.free(em, h, date),
        version = previous.version + 1;
      await this.put(em, 'stock', 'stock:' + key, {
        hotel: this.code(h),
        type: 'SUITE_DELUXE',
        date,
        version,
        available,
      });
      await this.event(
        em,
        'alojamiento.stock.actualizado',
        this.code(h) + ':SUITE_DELUXE',
        {
          alojamientoId: this.code(h),
          tipoHabitacionCodigo: 'SUITE_DELUXE',
          fecha: date,
          unidadesDisponibles: available,
        },
        correlation,
      );
      const id = uid();
      await this.put(em, 'delivery', 'delivery:' + id, {
        id,
        key,
        version,
        date,
        item_id: this.code(h) + ':SUITE_DELUXE',
        available_units: available,
        reason,
        correlation,
        createdAt: Date.now(),
        rest: false,
        rabbitmq: false,
        attempts: 0,
        next: 0,
      });
    }
  }
  private fingerprint(operation: string, target: string, body: any) {
    return digest({ operation, target, body });
  }
  async mutate(
    action: 'create' | 'cancel',
    ref: string,
    b: any,
    key: string,
    actor: any,
    correlation: string,
  ) {
    if (!uuidV4.test(key || ''))
      problem(400, 'VALIDATION_FAILED', 'Idempotency-Key debe ser UUID v4');
    if (b.idempotency_key && b.idempotency_key !== key)
      problem(422, 'VALIDATION_FAILED', 'Clave del cuerpo distinta de la cabecera');
    const h = action === 'create' ? await this.hotel(b.alojamientoId) : undefined;
    const activeKey = actor.sub + ':' + key;
    if (this.inflight.has(activeKey))
      problem(409, 'IDEMPOTENCY_IN_PROGRESS', 'Operación en curso', { retry_after_seconds: 1 });
    this.inflight.add(activeKey);
    try {
      return await this.database.transaction(async (em) => {
        const order = action === 'cancel' ? await this.resolve(em, ref, actor) : undefined,
          target = order?.orderId || 'create',
          hash = this.fingerprint(action, target, b),
          id = 'idem:' + digest(activeKey),
          old = await this.get(em, id);
        if (old) {
          if (old.hash !== hash)
            problem(422, 'IDEMPOTENCY_KEY_REUSED', 'Clave reutilizada con otro cuerpo');
          return { ...old, replayed: true };
        }
        let status: number, body: any;
        try {
          if (action === 'create') {
            const titular = b.huespedTitular || {
              nombreCompleto: b.customer_contact?.full_name,
              tipoDocumento: b.customer_contact?.document_type,
              identificacion: b.customer_contact?.document_id,
              email: b.customer_contact?.email,
              telefono: b.customer_contact?.phone,
            };
            if (!validDocument(titular.tipoDocumento, titular.identificacion))
              problem(422, 'INVALID_DOCUMENT', 'Documento del titular inválido');
            let frozenQuote: any;
            if (b.cotizacionId) {
              frozenQuote = await this.get(em, 'quote:' + b.cotizacionId);
              if (!frozenQuote || frozenQuote.expires <= new Date().toISOString())
                problem(409, 'QUOTE_EXPIRED', 'Cotización vencida');
              if (digest(frozenQuote.request) !== digest(this.request(b)))
                problem(422, 'VALIDATION_FAILED', 'La cotización corresponde a otra estancia');
            }
            const p = await this.price(em, b, h, frozenQuote?.breakdown);
            let breakdown = p.breakdown;
            if (b.cotizacionId) {
              const quote = await this.get(em, 'quote:' + b.cotizacionId);
              if (!quote || quote.expires <= new Date().toISOString())
                problem(409, 'QUOTE_EXPIRED', 'Cotización vencida');
              if (digest(quote.request) !== digest(this.request(b)))
                problem(422, 'VALIDATION_FAILED', 'La cotización corresponde a otra estancia');
              breakdown = { ...quote.breakdown };
              if (b.paquete) {
                breakdown.descuentoCombo = p.breakdown.descuentoCombo;
                breakdown.totalPagar = money(
                  new Decimal(breakdown.subtotal)
                    .plus(breakdown.ivaValor)
                    .plus(breakdown.tasaMunicipal)
                    .minus(breakdown.descuentoCombo),
                );
              }
            }
            if (b.totalPagar !== breakdown.totalPagar)
              problem(409, 'PRICE_MISMATCH', 'El total no coincide exactamente');
            if (p.remaining < p.r.quantity)
              problem(
                409,
                'OUT_OF_STOCK',
                'Sin habitaciones disponibles para las fechas solicitadas',
              );
            const code = uid().replace(/-/g, '').slice(0, 20).toUpperCase(),
              now = new Date().toISOString();
            const created = {
              orderId: uid(),
              external_order_id: 'ORD-HTL-' + code,
              externalOrderId: 'ORD-HTL-' + code,
              codigoReserva: 'BK-HOTEL-' + code,
              estado: 'CONFIRMED',
              alojamientoId: b.alojamientoId,
              alojamientoNombre: h.nombre,
              tipoHabitacionCodigo: p.r.type,
              tipoHabitacion: 'Habitación estándar',
              planTarifaCodigo: p.r.plan,
              modeloPago: 'PREPAGO',
              cantidadHabitaciones: p.r.quantity,
              ocupantes: p.r.occupants,
              regimen: p.r.regime,
              checkinFecha: p.r.start,
              checkoutFecha: p.r.end,
              noches: p.days.length,
              checkinHabilitadoDesde: localInstant(p.r.start).toISOString(),
              earlyCheckinAutorizado: false,
              huespedTitular: titular,
              desgloseFiscal: {
                subtotal: breakdown.subtotal,
                ivaPorcentaje: 15,
                ivaValor: breakdown.ivaValor,
                iva15Pct: breakdown.ivaValor,
                tasaMunicipal: breakdown.tasaMunicipal,
                descuentoCombo: breakdown.descuentoCombo,
                total: breakdown.totalPagar,
                impuestos: breakdown.impuestos,
              },
              total: breakdown.totalPagar,
              currency: 'USD',
              politicaCancelacionAplicable: {
                reembolso100HastaFecha: new Date(
                  localInstant(p.r.start).getTime() - 48 * 3600000,
                ).toISOString(),
                esReembolsable: true,
                descripcion: 'Cancelación gratuita hasta 48 horas antes',
              },
              historialEstados: [{ estado: 'CONFIRMED', en: now }],
              createdAt: now,
              clientId: actor.sub,
              ...(b.saga_id ? { saga_id: b.saga_id } : {}),
              ...(b.cotizacionId ? { cotizacionId: b.cotizacionId } : {}),
            };
            await this.put(em, 'order', 'order:' + created.orderId, created);
            await this.stock(em, h, p.days, 'ORDER_CREATED', correlation);
            await this.event(
              em,
              'alojamiento.reserva.confirmada',
              created.orderId,
              {
                orderId: created.orderId,
                external_order_id: created.external_order_id,
                estado: created.estado,
                alojamientoId: created.alojamientoId,
                total: created.total,
                ...(created.saga_id ? { saga_id: created.saga_id } : {}),
              },
              correlation,
            );
            status = 201;
            body = this.view(created);
          } else {
            if (!['PENDING', 'CONFIRMED', 'CANCELLED'].includes(order.estado))
              problem(409, 'INVALID_STATE_TRANSITION', 'No se puede cancelar esta estancia');
            if (order.estado === 'CANCELLED') {
              status = 200;
              body = { ...order.cancelResponse, yaCancelada: true };
            } else {
              if (b.solicitadoPor === 'SAGA_ORCHESTRATOR' && !actor.roles?.includes('SERVICE'))
                problem(403, 'FORBIDDEN', 'Compensación reservada al servicio');
              const saga = b.solicitadoPor === 'SAGA_ORCHESTRATOR',
                percent =
                  saga ||
                  Date.now() <=
                    Date.parse(order.politicaCancelacionAplicable.reembolso100HastaFecha)
                    ? 100
                    : 0,
                refund = money(new Decimal(order.total).times(percent).div(100));
              body = {
                orderId: order.orderId,
                external_order_id: order.external_order_id,
                estado: 'CANCELLED',
                refundStatus: saga ? 'COMPENSATED' : percent ? 'REFUNDED' : 'NO_REFUND',
                codigoReembolso:
                  'REF-HTL-' + String(randomBytes(4).readUInt32BE()).padStart(5, '0'),
                porcentajeReembolso: percent,
                montoReembolsado: refund,
                penalidad: money(new Decimal(order.total).minus(refund)),
                cuposRestaurados: true,
                yaCancelada: false,
                timestamp: new Date().toISOString(),
              };
              Object.assign(order, { estado: 'CANCELLED', cancelResponse: body });
              order.historialEstados.push({ estado: 'CANCELLED', en: body.timestamp });
              await this.put(em, 'order', 'order:' + order.orderId, order);
              await this.stock(
                em,
                await this.hotel(order.alojamientoId),
                dates(order.checkinFecha, order.checkoutFecha, true),
                'ORDER_CANCELLED',
                correlation,
              );
              await this.event(
                em,
                'alojamiento.reserva.cancelada',
                order.orderId,
                {
                  orderId: order.orderId,
                  external_order_id: order.external_order_id,
                  estado: order.estado,
                },
                correlation,
              );
              status = 200;
            }
          }
        } catch (e) {
          if (!(e instanceof CanonicalProblem)) throw e;
          status = e.status;
          body = {
            type: 'about:blank',
            title: e.message,
            status,
            detail: e.message,
            code: e.code,
            ...e.extra,
          };
        }
        const result = {
          hash,
          status,
          body,
          createdAt: Date.now(),
          orderId: body.orderId || order?.orderId,
        };
        await this.put(em, 'idem', id, result);
        return result;
      });
    } finally {
      this.inflight.delete(activeKey);
    }
  }
  private inflight = new Set<string>();
  view(o: any) {
    const { clientId: _clientId, cancelResponse: _cancel, ...view } = o;
    return view;
  }
  async orders(query: any, actor: any) {
    let orders = (await this.records(this.database.db.manager, 'order')).filter(
      (o) =>
        o.clientId === actor.sub ||
        actor.roles?.includes('SERVICE') ||
        actor.roles?.includes('ADMIN'),
    );
    if (query.saga_id) orders = orders.filter((o) => o.saga_id === query.saga_id);
    if (query.idempotency_key) {
      const idem = await this.get(
        this.database.db.manager,
        'idem:' + digest(actor.sub + ':' + query.idempotency_key),
      );
      orders = orders.filter((o) => o.orderId === idem?.orderId);
    }
    return page(
      orders.map((o) => this.view(o)),
      query,
    );
  }
  async snapshot(code: string, start: string, end: string) {
    const h = await this.hotel(code),
      days = dates(start, end, true);
    return this.database.transaction(async (em) => {
      const orders = await this.records(em, 'order'),
        blocks = await this.records(em, 'block'),
        rows = [];
      for (const date of days) {
        const free = await this.free(em, h, date),
          blocked = blocks
            .filter((b) => b.hotel === code && b.active && b.start <= date && b.end > date)
            .reduce((s, b) => s + b.quantity, 0),
          reserved = orders
            .filter(
              (o) =>
                o.alojamientoId === code &&
                o.estado !== 'CANCELLED' &&
                o.checkinFecha <= date &&
                o.checkoutFecha > date,
            )
            .reduce((s, o) => s + o.cantidadHabitaciones, 0);
        rows.push({
          fecha: date,
          tipoHabitacionCodigo: 'SUITE_DELUXE',
          habitacionesTotales: free + blocked + reserved,
          reservadas: reserved,
          bloqueadas: blocked,
          disponibles: free,
          tarifas: [{ planTarifaCodigo: 'FLEX_BB', precioNoche: money(h.precioPorNoche) }],
        });
      }
      return {
        alojamientoId: code,
        desde: start,
        hasta: end,
        generadoEn: new Date().toISOString(),
        hash: digest(rows),
        noches: rows,
      };
    });
  }
  async promotion(em: EntityManager) {
    return (
      (await this.get(em, 'promotion')) || {
        tienda_id: process.env.NODE_ID || 'NODE_ALO_KAWSAY',
        vertical: 'alojamientos',
        permite_promociones: false,
        porcentaje_descuento_maximo: 0,
        destinos_habilitados: [],
      }
    );
  }
  async setPromotion(b: any) {
    if (
      (!b.permite_promociones && b.porcentaje_descuento_maximo !== 0) ||
      (b.vigencia_hasta && b.vigencia_hasta < localToday())
    )
      problem(422, 'VALIDATION_FAILED', 'Acuerdo promocional inválido');
    return this.database.transaction((em) =>
      this.put(em, 'promotion', 'promotion', {
        ...b,
        tienda_id: process.env.NODE_ID || 'NODE_ALO_KAWSAY',
        vertical: 'alojamientos',
        updated_at: new Date().toISOString(),
      }),
    );
  }
  async block(b: any, correlation: string) {
    const h = await this.hotel(b.alojamientoId),
      days = dates(b.fechaInicio, b.fechaFin),
      quantity = b.cantidadHabitaciones;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > h.habitaciones)
      problem(422, 'VALIDATION_FAILED', 'Cantidad inválida');
    return this.database.transaction(async (em) => {
      for (const d of days)
        if ((await this.free(em, h, d)) < quantity)
          problem(409, 'OUT_OF_STOCK', 'No se bloquean habitaciones ya reservadas');
      const id = uid();
      await this.put(em, 'block', 'block:' + id, {
        id,
        hotel: b.alojamientoId,
        start: b.fechaInicio,
        end: b.fechaFin,
        quantity,
        active: true,
      });
      await this.stock(em, h, days, 'ROOM_BLOCKED', correlation);
      return { id };
    });
  }
  async unblock(id: string, correlation: string) {
    return this.database.transaction(async (em) => {
      const b = await this.get(em, 'block:' + id);
      if (!b) problem(404, 'NOT_FOUND', 'Bloqueo inexistente');
      if (b.active) {
        b.active = false;
        await this.put(em, 'block', 'block:' + id, b);
        await this.stock(
          em,
          await this.hotel(b.hotel),
          dates(b.start, b.end, true),
          'ROOM_UNBLOCKED',
          correlation,
        );
      }
      return { id, liberado: true };
    });
  }
  async loadStock(b: any, correlation: string) {
    const days = dates(b.desde, b.hasta, true);
    return this.database.transaction(async (em) => {
      for (const h of await this.hotels())
        await this.stock(em, h, days, 'INVENTORY_LOADED', correlation);
      return { noches: days.length };
    });
  }
  async feed(query: any) {
    const after = Number(query.after || 0),
      limit = Number(query.limit || 50);
    if (
      !Number.isSafeInteger(after) ||
      after < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 200
    )
      problem(400, 'VALIDATION_FAILED', 'Cursor inválido');
    const events = (await this.records(this.database.db.manager, 'event'))
      .filter((e) => e.sequence > after && (!query.type || query.type === e.type))
      .sort((a, b) => a.sequence - b.sequence)
      .slice(0, limit);
    return {
      eventos: events,
      next_after: events[events.length - 1]?.sequence || after,
      has_more: events.length === limit,
    };
  }
  async reception(action: string, ref: string, b: any, actor: any, correlation: string) {
    return this.database.transaction(async (em) => {
      const o = await this.resolve(em, ref, actor),
        now = new Date();
      if (action === 'setEarlyCheckin') {
        if (o.estado !== 'CONFIRMED')
          problem(409, 'INVALID_STATE_TRANSITION', 'Reserva no confirmada');
        o.earlyCheckinAutorizado = b.autorizado;
        o.checkinHabilitadoDesde = b.autorizado
          ? b.habilitadoDesde || now.toISOString()
          : localInstant(o.checkinFecha).toISOString();
        await this.put(em, 'order', 'order:' + o.orderId, o);
        return this.view(o);
      }
      if (action === 'checkInOrder') {
        if (o.estado !== 'CONFIRMED')
          problem(409, 'INVALID_STATE_TRANSITION', 'Reserva no confirmada');
        if (b.titularIdentificacion !== o.huespedTitular.identificacion)
          problem(403, 'FORBIDDEN', 'El documento no corresponde al titular');
        if (now.getTime() < Date.parse(o.checkinHabilitadoDesde))
          problem(422, 'CHECKIN_TIME_NOT_REACHED', 'Check-in aún no habilitado', {
            habilitadoDesde: o.checkinHabilitadoDesde,
          });
        if (now >= localInstant(o.checkoutFecha, '11:00'))
          problem(422, 'VALIDATION_FAILED', 'La estancia terminó');
        const dirty = (await this.records(em, 'cleaning'))
            .filter((c) => c.hotel === o.alojamientoId && !c.ready)
            .reduce((s, c) => s + c.quantity, 0),
          h = await this.hotel(o.alojamientoId);
        const occupied = (await this.records(em, 'order'))
          .filter((x) => x.alojamientoId === o.alojamientoId && x.estado === 'CHECKED_IN')
          .reduce((s, x) => s + x.cantidadHabitaciones, 0);
        if (h.habitaciones - dirty - occupied < o.cantidadHabitaciones)
          problem(409, 'CONFLICT', 'Habitación pendiente de preparación e inspección');
        const pin = randomBytes(12).toString('hex');
        o.estado = 'CHECKED_IN';
        o.habitacionAsignada = 'Habitación ' + o.orderId.slice(0, 8);
        await this.put(em, 'digital-key', 'digital-key:' + o.orderId, {
          hash: digest(pin),
          revoked: false,
        });
        o.historialEstados.push({ estado: o.estado, en: now.toISOString() });
        await this.put(em, 'order', 'order:' + o.orderId, o);
        await this.event(
          em,
          'alojamiento.checkin.completado',
          o.orderId,
          { orderId: o.orderId, external_order_id: o.external_order_id, estado: o.estado },
          correlation,
        );
        return {
          reservaId: o.orderId,
          estado: o.estado,
          habitacionAsignada: o.habitacionAsignada,
          claveAccesoDigital: pin,
          checkInHora: now.toISOString(),
          instruccionesAcceso: 'Credencial del prototipo; no conectada a una cerradura física.',
        };
      }
      if (o.estado !== 'CHECKED_IN')
        problem(409, 'INVALID_STATE_TRANSITION', 'La reserva no tiene check-in');
      const extra = money(
        (b.consumosMinibar || []).reduce(
          (s, l) => s.plus(new Decimal(l.precio).times(l.cantidad || 1)),
          new Decimal(0),
        ),
      );
      o.estado = 'CHECKED_OUT';
      o.historialEstados.push({ estado: o.estado, en: now.toISOString() });
      await this.put(em, 'order', 'order:' + o.orderId, o);
      const key = await this.get(em, 'digital-key:' + o.orderId);
      if (key) {
        key.revoked = true;
        await this.put(em, 'digital-key', 'digital-key:' + o.orderId, key);
      }
      await this.put(em, 'cleaning', 'cleaning:' + o.orderId, {
        orderId: o.orderId,
        hotel: o.alojamientoId,
        quantity: o.cantidadHabitaciones,
        checkout: now.toISOString(),
        due: localInstant(o.checkoutFecha).toISOString(),
        ready: false,
      });
      await this.event(
        em,
        'alojamiento.checkout.completado',
        o.orderId,
        { orderId: o.orderId, external_order_id: o.external_order_id, estado: o.estado },
        correlation,
      );
      return {
        orderId: o.orderId,
        estado: o.estado,
        habitacionLiberada: o.habitacionAsignada,
        consumosAdicionales: extra,
        claveDigitalRevocada: true,
        checkOutHora: now.toISOString(),
      };
    });
  }
  async finishCleaning(ref: string) {
    return this.database.transaction(async (em) => {
      const row = await this.get(em, 'cleaning:' + ref);
      if (!row) problem(404, 'NOT_FOUND', 'Tarea inexistente');
      row.ready = true;
      row.disinfectedAt = new Date().toISOString();
      row.inspectedAt = row.disinfectedAt;
      await this.put(em, 'cleaning', 'cleaning:' + ref, row);
      return { orderId: ref, estado: 'READY' };
    });
  }
  async reviews(hotel: string, query: any) {
    await this.hotel(hotel);
    const rows = (await this.records(this.database.db.manager, 'review'))
        .filter((r) => r.hotel === hotel)
        .map(({ hotel: _hotel, orderId: _order, ...rest }) => rest),
      result = page(rows, query);
    return {
      alojamientoId: hotel,
      scorePromedio: rows.length
        ? rows.reduce((s, r) => s + r.calificacionGlobal, 0) / rows.length
        : 0,
      totalResenas: rows.length,
      metadata: result.metadata,
      resenas: result.data,
    };
  }
  async review(hotel: string, b: any, actor: any) {
    await this.hotel(hotel);
    return this.database.transaction(async (em) => {
      const order = await this.resolve(em, b.reservaId, actor);
      if (order.alojamientoId !== hotel)
        problem(422, 'VALIDATION_FAILED', 'Alojamiento no corresponde');
      if (order.estado !== 'CHECKED_OUT')
        problem(409, 'INVALID_STATE_TRANSITION', 'Reseña exige checkout');
      if (await this.get(em, 'review:' + order.orderId))
        problem(409, 'CONFLICT', 'Reserva ya reseñada');
      const row = {
        id: uid(),
        hotel,
        orderId: order.orderId,
        autorNombre: 'Huésped verificado',
        calificacionGlobal: b.calificacionGlobal,
        comentario: b.comentario,
        fecha: localToday(),
        estadiaVerificada: true,
        ...(b.tipoViaje ? { tipoViaje: b.tipoViaje } : {}),
      };
      await this.put(em, 'review', 'review:' + order.orderId, row);
      const { hotel: _hotel, orderId: _order, ...result } = row;
      return result;
    });
  }

  // Implementación de canales separada del commit de la reserva. Cada canal conserva su ACK.
  async flushStock() {
    if (this.running || this.stopping || !this.enabled || !this.channels().length) return;
    this.running = true;
    try {
      const claimed = await this.database.transaction(async (em) => {
        const lease = await this.get(em, 'stock-worker');
        if (lease && lease.until > Date.now() && lease.owner !== this.workerId) return false;
        await this.put(em, 'meta', 'stock-worker', {
          owner: this.workerId,
          until: Date.now() + 300000,
        });
        return true;
      });
      if (!claimed) return;
      const pending = (await this.records(this.database.db.manager, 'delivery')).sort(
        (a, b) => a.createdAt - b.createdAt || a.version - b.version,
      );
      this.stockDegraded = pending.some(
        (d) => d.attempts > 0 && this.channels().some((c) => !d[c]),
      );
      const blocked = new Set<string>();
      let count = 0;
      for (const item of pending) {
        for (const channel of this.channels()) {
          const key = channel + ':' + item.key;
          if (item[channel] || blocked.has(key)) continue;
          if (item.next > Date.now()) {
            blocked.add(key);
            continue;
          }
          if (count++ >= 20) break;
          try {
            await this.deliverStock(channel, item);
            await this.database.transaction(async (em) => {
              const current = await this.get(em, 'delivery:' + item.id);
              current[channel] = true;
              await this.put(em, 'delivery', 'delivery:' + item.id, current);
            });
          } catch {
            blocked.add(key);
            await this.database.transaction(async (em) => {
              const current = await this.get(em, 'delivery:' + item.id);
              current.attempts++;
              current.next = Date.now() + Math.min(60000, 500 * 2 ** Math.min(current.attempts, 7));
              await this.put(em, 'delivery', 'delivery:' + item.id, current);
            });
          }
        }
        if (count >= 20) break;
      }
    } finally {
      await this.database
        .transaction(async (em) => {
          const lease = await this.get(em, 'stock-worker');
          if (lease?.owner === this.workerId)
            await this.put(em, 'meta', 'stock-worker', { owner: this.workerId, until: 0 });
        })
        .catch(() => {});
      this.running = false;
    }
  }
  private async deliverStock(channel: string, item: any) {
    if (channel === 'rest') {
      const url = new URL(process.env.BOOKING_REST_STOCK_URL || '');
      if (
        url.protocol !== 'https:' &&
        !(
          process.env.NODE_ENV !== 'production' && ['127.0.0.1', 'localhost'].includes(url.hostname)
        )
      )
        throw Error('Stock REST requiere HTTPS');
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': process.env.BOOKING_API_KEY || process.env.API_KEY,
          'X-Correlation-ID': item.correlation,
          'X-Event-ID': item.id,
          'X-Stock-Version': String(item.version),
        },
        body: JSON.stringify({
          item_id: item.item_id,
          available_units: item.available_units,
          date: item.date,
          reason: item.reason,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw Error('Stock REST rechazado');
      const text = await response.text();
      if (text) {
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw Error('ACK REST no JSON');
        }
        if (parsed.success === false) throw Error('ACK REST negativo');
      }
    } else {
      if (!this.channel) {
        const url = process.env.RABBITMQ_URL;
        if (!url?.startsWith('amqps://') && process.env.NODE_ENV === 'production')
          throw Error('CloudAMQP requiere AMQPS');
        this.connection = await amqp.connect(url, { timeout: 5000 });
        this.connection.on('error', () => {
          this.channel = null;
        });
        this.connection.on('close', () => {
          this.channel = null;
        });
        this.channel = await this.connection.createConfirmChannel();
        this.channel.on('error', () => {
          this.channel = null;
        });
        this.channel.on('close', () => {
          this.channel = null;
        });
        await this.channel.assertExchange('booking.events', 'topic', { durable: true });
      }
      const ch = this.channel;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          ch.close().catch(() => {});
          reject(Error('ACK RabbitMQ vencido'));
        }, 5000);
        let returned = false;
        const onReturn = (message: any) => {
          if (message.properties.messageId === item.id) returned = true;
        };
        ch.on('return', onReturn);
        ch.publish(
          'booking.events',
          'stock.updated',
          Buffer.from(
            JSON.stringify({
              service_id: process.env.NODE_ID,
              item_id: item.item_id,
              available_units: item.available_units,
              date: item.date,
            }),
          ),
          {
            persistent: true,
            mandatory: true,
            contentType: 'application/json',
            messageId: item.id,
            correlationId: item.correlation,
            timestamp: Math.floor(item.createdAt / 1000),
            headers: { stock_version: item.version },
          },
          (err: any) => {
            clearTimeout(timer);
            ch.off('return', onReturn);
            if (err || returned) reject(Error('RabbitMQ sin confirmación o sin ruta'));
            else resolve();
          },
        );
      });
    }
  }
}
