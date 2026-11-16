import { Router, json, urlencoded } from 'express';
import { CanonicalService } from './canonical.service';
import {
  canonicalContract,
  CanonicalProblem,
  dates,
  digest,
  problem,
  uid,
  validateCanonical,
} from './canonical-contract';
export function canonicalRouter(service: CanonicalService) {
  const router = Router();
  router.use(json({ limit: '128kb' }), urlencoded({ extended: false, limit: '8kb' }));
  const routes: any[] = Object.entries(canonicalContract.paths)
    .flatMap(([path, methods]: any) =>
      Object.entries(methods)
        .filter(([, op]: any) => op.operationId)
        .map(([method, op]: any) => ({
          path,
          method: method.toUpperCase(),
          op,
          keys: [...path.matchAll(/\{([^}]+)\}/g)].map((x) => x[1]),
          regex: new RegExp('^' + path.replace(/\{[^}]+\}/g, '([^/]+)') + '/?$'),
        })),
    )
    .sort((a, b) => a.keys.length - b.keys.length || b.path.length - a.path.length);
  const rates = new Map<string, { until: number; count: number }>();
  router.use(async (req: any, res: any) => {
    const started = Date.now();
    let correlation = req.headers['x-correlation-id'] || uid();
    const sendProblem = (status: number, code: string, message: string, extra: any = {}) =>
      res
        .status(status)
        .type('application/problem+json')
        .json({
          type: 'about:blank',
          title: message,
          status,
          detail: message,
          instance: req.originalUrl.split('?')[0],
          code,
          correlation_id: correlation,
          ...extra,
        });
    try {
      if (!/^[A-Za-z0-9._:-]{4,64}$/.test(correlation)) {
        correlation = uid();
        problem(400, 'VALIDATION_FAILED', 'X-Correlation-ID inválido');
      }
      res.setHeader('X-Correlation-ID', correlation);
      res.setHeader('Cache-Control', 'no-store');
      if (!service.enabled) problem(503, 'PROVIDER_DISABLED', 'API canónica deshabilitada');
      const rateKey = req.ip || 'local',
        rate = rates.get(rateKey),
        current = rate && rate.until > Date.now() ? rate : { until: Date.now() + 60000, count: 0 };
      current.count++;
      rates.set(rateKey, current);
      if (rates.size > 10000)
        for (const [key, v] of rates) if (v.until < Date.now()) rates.delete(key);
      res.setHeader('RateLimit-Limit', '600');
      res.setHeader('RateLimit-Remaining', String(Math.max(0, 600 - current.count)));
      res.setHeader('RateLimit-Reset', String(Math.ceil(current.until / 1000)));
      if (current.count > 600) {
        res.setHeader('Retry-After', '60');
        problem(429, 'RATE_LIMITED', 'Demasiadas solicitudes');
      }
      if (req.path === '/openapi.json')
        return res.json({ ...canonicalContract, servers: [{ url: '/api/v2' }] });
      if (req.path === '/oauth/token' && req.method === 'POST')
        return res.json(service.token(req.body || {}, req.headers.authorization));
      if (
        process.env.PROVIDER_DISABLED === 'true' &&
        (req.method !== 'GET' || req.path === '/alojamientos/health')
      ) {
        res.setHeader('Retry-After', '30');
        if (req.path === '/alojamientos/health')
          return res.status(503).json({
            status: 'DOWN',
            semaforo: 'RED',
            service: 'MS_ALOJAMIENTOS',
            latency_ms: 0,
            timestamp: new Date().toISOString(),
            circuit_breaker: 'MANUALLY_OPEN',
          });
        problem(503, 'PROVIDER_DISABLED', 'Proveedor temporalmente deshabilitado');
      }
      // Extensiones administrativas, fuera del documento canónico inmutable.
      if (req.path.startsWith('/alojamientos/admin/')) {
        service.auth(req, 'alojamientos:admin');
        let data;
        if (req.path === '/alojamientos/admin/stock/load' && req.method === 'POST')
          data = await service.loadStock(req.body, correlation);
        else if (req.path === '/alojamientos/admin/blocks' && req.method === 'POST')
          data = await service.block(req.body, correlation);
        else if (/^\/alojamientos\/admin\/blocks\/[^/]+$/.test(req.path) && req.method === 'DELETE')
          data = await service.unblock(req.path.split('/').pop(), correlation);
        else if (req.path === '/alojamientos/admin/stock/status' && req.method === 'GET') {
          const rows = await service.records(service.database.db.manager, 'delivery');
          data = {
            channels: service.channels(),
            pending: rows.filter((x) => service.channels().some((c) => !x[c])).length,
            failed: rows.filter((x) => x.attempts > 0 && service.channels().some((c) => !x[c]))
              .length,
          };
        } else if (
          /^\/alojamientos\/admin\/cleaning\/[^/]+$/.test(req.path) &&
          req.method === 'POST'
        )
          data = await service.finishCleaning(req.path.split('/').pop());
        else problem(404, 'NOT_FOUND', 'Ruta administrativa inexistente');
        return res.json(data);
      }
      const route = routes.find((r) => r.method === req.method && r.regex.test(req.path));
      if (!route) problem(404, 'NOT_FOUND', 'Ruta no definida en el contrato');
      const match = req.path.match(route.regex),
        params = Object.fromEntries(
          route.keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]),
        ),
        op = route.op,
        id = params.orderId || params.reservationId || params.id;
      const operation = op.operationId.split('_alojamientos')[0],
        body = req.body || {},
        query = { ...req.query };
      const scope = op.security?.find((s: any) => s.OAuth2ClientCredentials)
        ?.OAuth2ClientCredentials?.[0];
      const secured = (op.security ?? canonicalContract.security ?? []).some(
        (s: any) => Object.keys(s).length > 0,
      );
      const actor = secured ? service.auth(req, scope) : undefined;
      if (
        actor &&
        op['x-required-roles'] &&
        !op['x-required-roles'].some((role: string) => actor.roles?.includes(role)) &&
        !(scope && actor.roles?.includes('SERVICE'))
      )
        problem(403, 'FORBIDDEN', 'Rol no autorizado para esta operación');
      for (const entry of op.parameters || []) {
        const p = entry.$ref
          ? canonicalContract.components.parameters[entry.$ref.split('/').pop()]
          : entry;
        if (p.in === 'query') {
          if (p.required && query[p.name] === undefined)
            problem(400, 'VALIDATION_FAILED', 'Parámetro requerido: ' + p.name);
          if (query[p.name] !== undefined && p.schema?.type === 'integer') {
            query[p.name] = Number(query[p.name]);
            if (
              !Number.isInteger(query[p.name]) ||
              (p.schema.minimum !== undefined && query[p.name] < p.schema.minimum) ||
              (p.schema.maximum !== undefined && query[p.name] > p.schema.maximum)
            )
              problem(400, 'VALIDATION_FAILED', 'Parámetro inválido: ' + p.name);
          }
        }
      }
      const schema = op.requestBody?.content?.['application/json']?.schema?.$ref?.split('/').pop();
      if (schema) validateCanonical(schema, body);
      if (operation === 'createOrder' && params.id && params.id !== body.alojamientoId)
        problem(422, 'VALIDATION_FAILED', 'Alojamiento de ruta y cuerpo no coinciden');
      let result: any,
        status = 200;
      if (operation === 'getHealth') {
        let connected = true;
        let timer;
        try {
          await Promise.race([
            service.database.db.query('SELECT 1'),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(Error('DB timeout')), 700);
            }),
          ]);
        } catch {
          connected = false;
        } finally {
          clearTimeout(timer);
        }
        const degraded = service.stockDegraded;
        result = {
          status: !connected ? 'DOWN' : degraded ? 'DEGRADED' : 'HEALTHY',
          semaforo: !connected ? 'RED' : degraded ? 'YELLOW' : 'GREEN',
          service: 'MS_ALOJAMIENTOS',
          version: '2.2.0',
          latency_ms: Date.now() - started,
          uptime_seconds: Math.floor(process.uptime()),
          database: { status: connected ? 'CONNECTED' : 'DISCONNECTED' },
          circuit_breaker: 'CLOSED',
          timestamp: new Date().toISOString(),
          nodo_id: process.env.NODE_ID || 'NODE_ALO_KAWSAY',
          vertical: 'ALOJAMIENTOS',
        };
        status = connected ? 200 : 503;
      } else if (operation === 'listAlojamientos') {
        result = await service.catalog(query);
        const tag = '"' + digest(result) + '"';
        res.setHeader('ETag', tag);
        res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
        if (req.headers['if-none-match'] === tag) return res.status(304).end();
      } else if (operation === 'searchAlojamientos') result = await service.search(body);
      else if (operation === 'listCategorias')
        result = [{ id: 'cat-hotel', nombre: 'Hotel', slug: 'hotel', orden: 1 }];
      else if (operation === 'getAlojamiento') {
        result = await service.detail(id);
        const tag = '"' + digest(result) + '"';
        res.setHeader('ETag', tag);
        if (req.headers['if-none-match'] === tag) return res.status(304).end();
      } else if (operation === 'listHabitaciones') result = await service.rooms(id);
      else if (operation === 'quoteAvailability') result = await service.quote(body);
      else if (operation === 'getAvailability') {
        const quote = await service.quote({
          alojamientoId: id,
          tipoHabitacionCodigo: query.tipoHabitacion || 'SUITE_DELUXE',
          fechaInicio: query.checkin,
          fechaFin: query.checkout,
          cantidadHabitaciones: Number(query.rooms || 1),
          ocupantes: { adultos: Number(query.adults || 2), ninos: Number(query.children || 0) },
        });
        result = {
          alojamientoId: id,
          checkin: query.checkin,
          checkout: query.checkout,
          noches: dates(query.checkin, query.checkout).length,
          opciones: [
            {
              tipoHabitacionCodigo: quote.tipoHabitacionCodigo,
              planTarifaCodigo: quote.planTarifaCodigo,
              estaDisponible: quote.estaDisponible,
              habitacionesRemanentes: quote.habitacionesRemanentes,
              precioNoche: quote.desglosePrecio.precioNoche,
              precioTotalEstancia: quote.precioTotalCotizado,
            },
          ],
        };
      } else if (operation === 'getInventorySnapshot')
        result = await service.snapshot(id, query.desde, query.hasta);
      else if (operation === 'createOrder' || operation === 'cancelOrder') {
        const r = await service.mutate(
          operation === 'createOrder' ? 'create' : 'cancel',
          id,
          body,
          req.headers['idempotency-key'],
          actor,
          correlation,
        );
        result = r.body;
        status = r.status;
        if (r.replayed) res.setHeader('Idempotent-Replayed', 'true');
        if (result.orderId && status === 201)
          res.setHeader('Location', '/api/v2/alojamientos/orders/' + result.orderId);
        if (status >= 400) return sendProblem(status, result.code, result.detail, result);
      } else if (operation === 'listOrders') result = await service.orders(query, actor);
      else if (operation === 'getOrder')
        result = service.view(await service.resolve(service.database.db.manager, id, actor));
      else if (operation === 'listMyReservations') {
        const list = await service.orders(query, actor);
        result = {
          metadata: list.metadata,
          data: list.data.map((o) => ({
            id: o.orderId,
            reservation_code: o.codigoReserva,
            external_order_id: o.external_order_id,
            accommodation_id: o.alojamientoId,
            accommodation_name: o.alojamientoNombre,
            room_type: o.tipoHabitacionCodigo,
            checkin: o.checkinFecha,
            checkout: o.checkoutFecha,
            status: o.estado,
            total_price: o.total,
            currency: 'USD',
          })),
        };
      } else if (operation === 'getPromotionContract')
        result = await service.promotion(service.database.db.manager);
      else if (operation === 'putPromotionContract') result = await service.setPromotion(body);
      else if (operation === 'listOutboxEvents') result = await service.feed(query);
      else if (['setEarlyCheckin', 'checkInOrder', 'checkOutOrder'].includes(operation))
        result = await service.reception(operation, id, body, actor, correlation);
      else if (operation === 'listResenas') result = await service.reviews(id, query);
      else if (operation === 'createResena') {
        result = await service.review(id, body, actor);
        status = 201;
      } else problem(404, 'NOT_FOUND', 'Operación inexistente');
      return res.status(status).json(result);
    } catch (e) {
      if (e.extra?.retry_after_seconds)
        res.setHeader('Retry-After', String(e.extra.retry_after_seconds));
      if (!(e instanceof CanonicalProblem))
        console.error('API v2: fallo interno', e.constructor?.name);
      return sendProblem(
        e instanceof CanonicalProblem ? e.status : 500,
        e instanceof CanonicalProblem ? e.code : 'INTERNAL_ERROR',
        e instanceof CanonicalProblem ? e.message : 'La solicitud no pudo procesarse',
        e instanceof CanonicalProblem ? e.extra : {},
      );
    }
  });
  router.use((err: any, req: any, res: any, _next: any) =>
    res.status(400).type('application/problem+json').json({
      type: 'about:blank',
      title: 'JSON inválido',
      status: 400,
      detail: 'Cuerpo JSON inválido',
      instance: req.originalUrl,
      code: 'VALIDATION_FAILED',
    }),
  );
  return router;
}
