import { Router, json } from 'express';
import { sign, verify } from 'jsonwebtoken';
import { randomUUID, createHmac } from 'crypto';
import { HttpException } from '@nestjs/common';
import { AlojamientosService } from './alojamientos.service';

const wrap = (data: any) => ({ data, request_id: randomUUID(), next_page: null });
const image =
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80';
export function azureWebRouter(identity: AlojamientosService) {
  const router = Router();
  router.use(json({ limit: '128kb' }));
  const enabled = () => process.env.AZURE_WEB_ENABLED === 'true';
  const secret = () => {
    const s = process.env.WEB_BRIDGE_SECRET;
    if (!s || s.length < 32) throw new HttpException('Integracion web no configurada', 503);
    return s;
  };
  const token = (payload: any, kind: string, expiresIn = 1800) =>
    sign({ ...payload, kind }, secret(), {
      algorithm: 'HS256',
      issuer: 'kawsay-web',
      audience: 'kawsay-web',
      expiresIn,
    });
  const decode = (value: string, kind: string) => {
    try {
      const p: any = verify(value, secret(), {
        algorithms: ['HS256'],
        issuer: 'kawsay-web',
        audience: 'kawsay-web',
      });
      if (p.kind !== kind) throw Error();
      return p;
    } catch {
      throw new HttpException('Cotizacion vencida o invalida; consulta nuevamente', 409);
    }
  };
  async function remote(
    path: string,
    body?: any,
    method = body === undefined ? 'GET' : 'POST',
    user?: any,
    key?: string,
  ) {
    const base = (process.env.AZURE_GATEWAY_URL || '').replace(/\/$/, '');
    if (!base || !process.env.AZURE_GATEWAY_API_KEY)
      throw new HttpException('Integracion Azure no configurada', 503);
    if (process.env.NODE_ENV === 'production' && !base.startsWith('https://'))
      throw new HttpException('Destino Azure invalido', 503);
    const headers: any = {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.AZURE_GATEWAY_API_KEY,
      'X-Correlation-ID': randomUUID(),
      'X-Web-Bridge-Channel': createHmac('sha256', secret()).update('kawsay-web-pricing').digest('hex'),
    };
    if (user)
      headers['X-Web-User-Token'] = sign(
        { email: user.email, name: user.name, role: user.role },
        secret(),
        {
          algorithm: 'HS256',
          subject: 'web:' + user.id,
          issuer: 'kawsay-web-bridge',
          audience: 'alojamientos',
          expiresIn: 60,
        },
      );
    if (key) headers['Idempotency-Key'] = key;
    let r: Response;
    try {
      r = await fetch(base + path, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(Math.min(120000, Math.max(30000, Number(process.env.AZURE_WEB_TIMEOUT_MS) || 30000))),
      });
    } catch {
      throw new HttpException('No se pudo conectar con Azure. Intenta nuevamente.', 503);
    }
    if (r.status === 204) return null;
    const data: any = await r.json();
    if (!r.ok)
      throw new HttpException(
        { message: data.detail || data.message || 'Operacion rechazada en Azure', code: data.code },
        r.status,
      );
    return data;
  }
  const citiesOf = (hotels: any[]) =>
    [...new Set(hotels.map((h) => h.destino))].map((name: string) => ({
      id: name,
      name,
      country: 'ec',
      provincia: '',
      latitud: 0,
      longitud: 0,
    }));
  async function pages(path: string, user?: any) {
    const data: any[] = [];
    let page = 1;
    for (;;) {
      const result = await remote(
        path + (path.includes('?') ? '&' : '?') + 'limit=50&page=' + page,
        undefined,
        'GET',
        user,
      );
      data.push(...result.data);
      if (!result.metadata?.has_next) return data;
      page++;
      if (page > 100) throw new HttpException('Demasiados resultados; usa filtros', 422);
    }
  }
  async function catalog(admin = false, user?: any) {
    if (!admin) return pages('/alojamientos');
    const result = await remote('/alojamientos/admin/web/propiedades', undefined, 'GET', user);
    return result.data || result;
  }
  async function hotel(h: any, detail = false) {
    const rooms = await remote('/alojamientos/' + encodeURIComponent(h.id) + '/habitaciones');
    const room = rooms.habitaciones?.[0] || {};
    const full = detail ? await remote('/alojamientos/' + encodeURIComponent(h.id)) : h;
    return {
      ...h,
      id: h.id,
      cityId: h.destino,
      tipo: h.tipoPropiedad || 'Hotel',
      descripcion: full.descripcion || '',
      coordenadasGps: full.coordenadasGps,
      image: h.fotos?.[0] || image,
      facilities: h.amenidades || [],
      reviews: [],
      score: null,
      habitaciones: room.habitacionesTotales || 0,
      capacidadAdultos: room.capacidadAdultos || 2,
      capacidadNinos: room.capacidadNinos || 0,
      published: h.active !== false,
      tienePiscina: (h.amenidades || []).includes('Piscina'),
      azure: true,
    };
  }
  function order(o: any) {
    const parts = (o.huespedTitular?.nombreCompleto || '').split(' ');
    return {
      order_id: o.orderId,
      external_order_id: o.external_order_id,
      locator: o.codigoReserva,
      status: o.estado,
      total_price: o.total,
      currency: o.currency,
      checkin: o.checkinFecha,
      checkout: o.checkoutFecha,
      createdAt: o.createdAt,
      estancia_estado:
        (
          {
            CONFIRMED: 'CONFIRMADA',
            CHECKED_IN: 'EN_CURSO',
            CHECKED_OUT: 'COMPLETADA',
            CANCELLED: 'CANCELADA',
          } as any
        )[o.estado] || o.estado,
      customer_details: {
        first_name: parts.shift() || '',
        last_name: parts.join(' '),
        email: o.huespedTitular?.email,
        documento: o.huespedTitular?.identificacion,
      },
      guests: {
        number_of_adults: o.ocupantes.adultos,
        number_of_rooms: o.cantidadHabitaciones,
        number_of_children: o.ocupantes.ninos || 0,
        children: o.ocupantes.edadesNinos || [],
      },
      accommodation_details: { id: o.alojamientoId, nombre: o.alojamientoNombre },
      puede_resenar: o.estado === 'CHECKED_OUT',
      _links:
        o.estado === 'CONFIRMED' ? { cancel: { href: '/orders/' + o.orderId + '/cancel' } } : {},
      canonical: o,
    };
  }
  const input = (b: any) => ({
    alojamientoId: b.accommodation,
    tipoHabitacionCodigo: 'SUITE_DELUXE',
    fechaInicio: b.checkin,
    fechaFin: b.checkout,
    cantidadHabitaciones: b.guests?.number_of_rooms || 1,
    ocupantes: {
      adultos: b.guests?.number_of_adults || 1,
      ninos: b.guests?.children?.length || 0,
      ...(b.guests?.children?.length ? { edadesNinos: b.guests.children } : {}),
    },
  });
  function invoice(o: any) {
    const v = order(o);
    return {
      id: o.orderId,
      numero: 'SIM-' + o.codigoReserva,
      estado: o.estado === 'CANCELLED' ? 'ANULADA' : 'EMITIDA',
      version: 1,
      fecha: o.createdAt,
      cliente: { ...v.customer_details, direccion: '' },
      reserva: { localizador: o.codigoReserva, entrada: o.checkinFecha, salida: o.checkoutFecha,
        external_order_id: o.external_order_id, alojamiento: o.alojamientoNombre,
        tipoHabitacion: o.tipoHabitacion, habitaciones: o.cantidadHabitaciones,
        adultos: o.ocupantes.adultos, ninos: o.ocupantes.ninos || 0,
        edadesNinos: o.ocupantes.edadesNinos || [], noches: o.noches,
        estado: o.estado, regimen: o.regimen, modeloPago: o.modeloPago },
      subtotal: o.desgloseFiscal.subtotal,
      impuestos: String(Number(o.desgloseFiscal.ivaValor) + Number(o.desgloseFiscal.tasaMunicipal)),
      total: o.total,
      detalles: [
        {
          descripcion: o.alojamientoNombre + ' · habitación por noche',
          cantidad: o.noches * o.cantidadHabitaciones,
          precio_unitario: o.desgloseFiscal.subtotal / (o.noches * o.cantidadHabitaciones),
          subtotal: o.desgloseFiscal.subtotal,
        },
      ],
      aviso: 'Comprobante de demostracion, no valido como factura tributaria',
    };
  }
  router.use(async (req: any, res: any) => {
    try {
      const path = req.path,
        method = req.method,
        b = req.body || {};
      if (path === '/config') return res.json({ mode: enabled() ? 'azure' : 'legacy' });
      if (!enabled()) throw new HttpException('Integracion Azure desactivada', 503);
      res.set('Cache-Control', 'no-store');
      const publicPath =
        [
          '/catalog',
          '/cities',
          '/details',
          '/search',
          '/availability',
          '/bulk-availability',
        ].includes(path) || /^\/catalog\/[^/]+(?:\/gallery)?$/.test(path);
      const user = publicPath ? undefined : await identity.auth(req, path.startsWith('/admin/'));
      const key = req.headers['idempotency-key'];
      let result: any;
      if (path === '/admin/geocode' && method === 'POST')
        return res.json(await remote('/alojamientos/admin/web/geocode', { query: b.query, latitud: b.latitud, longitud: b.longitud }, 'POST', user));
      if (path === '/admin/erp/categorias') return res.json([]);
      const reply = path.match(/^\/admin\/erp\/resenas\/([^/]+)$/);
      if (reply && method === 'PATCH')
        return res.json(
          await remote(
            '/alojamientos/admin/web/resenas/' + encodeURIComponent(reply[1]),
            b,
            'PATCH',
            user,
          ),
        );
      if (method === 'GET' && (path === '/catalog' || path === '/admin/accommodations'))
        return res.json(
          wrap(await Promise.all((await catalog(!!user, user)).map((h) => hotel(h)))),
        );
      if (method === 'GET' && path === '/cities') return res.json(wrap(citiesOf(await catalog())));
      const gallery = path.match(/^\/(?:catalog|admin\/accommodations)\/([^/]+)\/gallery$/);
      if (gallery) {
        const id = encodeURIComponent(gallery[1]);
        if (method === 'GET') {
          const h = await remote('/alojamientos/' + id);
          return res.json(
            (h.fotos || []).map((url: string) => ({
              url,
              descripcion: 'Fotografia del alojamiento',
              autor: '',
              licencia: '',
              fuente: '',
            })),
          );
        }
        return res.json(
          await remote('/alojamientos/admin/web/propiedades/' + id + '/gallery', b, 'PUT', user),
        );
      }
      const hmatch = path.match(/^\/admin\/accommodations\/([^/]+)$/);
      if (path === '/admin/accommodations' && method === 'POST') {
        const payload = {
          nombre: b.nombre,
          destino: String(b.cityId || b.destino),
          direccion: b.direccion,
          coordenadasGps: b.coordenadasGps,
          descripcion: b.descripcion,
          precioPorNoche:
            typeof b.precioPorNoche === 'string'
              ? b.precioPorNoche
              : Number(b.precioPorNoche).toFixed(2),
          habitaciones: b.habitaciones,
          adultos: b.capacidadAdultos,
          ninos: b.capacidadNinos,
          estrellas: 3,
          desde:
            b.desde ||
            new Intl.DateTimeFormat('en-CA', {
              timeZone: 'America/Guayaquil',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(new Date()),
          hasta: b.hasta,
          foto: b.image,
          amenidades: b.amenidades,
        };
        if (!payload.hasta)
          payload.hasta = new Date(Date.parse(payload.desde + 'T12:00:00Z') + 30 * 86400000)
            .toISOString()
            .slice(0, 10);
        result = await remote('/alojamientos/admin/propiedades', payload, 'POST', user, key);
        return res.status(201).json({ id: result.alojamientoId, ...result });
      }
      if (hmatch) {
        result = await remote(
          '/alojamientos/admin/web/propiedades/' + encodeURIComponent(hmatch[1]),
          method === 'DELETE' ? { published: false } : b,
          method === 'DELETE' ? 'PATCH' : method,
          user,
        );
        return res.json(result);
      }
      const cMatch = path.match(/^\/catalog\/([^/]+)$/);
      if (cMatch)
        return res.json(
          wrap(await hotel(await remote('/alojamientos/' + encodeURIComponent(cMatch[1])), true)),
        );
      if (path === '/details')
        return res.json(
          wrap(
            await Promise.all(
              (await catalog())
                .filter((h) => !b.accommodations || b.accommodations.includes(h.id))
                .map((h) => hotel(h, true)),
            ),
          ),
        );
      if (path === '/search') {
        const result = await remote('/alojamientos/search', {
          destino: b.city ? String(b.city) : undefined,
          fechaInicio: b.checkin,
          fechaFin: b.checkout,
          adultos: b.guests?.number_of_adults || 1,
          habitaciones: b.guests?.number_of_rooms || 1,
        });
        return res.json(
          wrap(
            await Promise.all(
              result.data.map(async (h) => ({
                ...(await hotel(h)),
                total_price: h.precioTotalEstancia,
              })),
            ),
          ),
        );
      }
      if (path === '/availability') {
        const parameters = input(b),
          quote = await remote('/alojamientos/availability', parameters);
        return res.json(
          wrap({
            available: quote.estaDisponible,
            products: quote.estaDisponible
              ? [
                  {
                    id: token({ input: parameters, quote }, 'product'),
                    total_price: quote.precioTotalCotizado,
                    nights: quote.nochesEstancia,
                    cancellation:
                      'Politica flexible: reembolso completo hasta 48 horas antes de la llegada',
                  },
                ]
              : [],
          }),
        );
      }
      if (path === '/orders/preview') {
        if (user.role === 'admin')
          throw new HttpException('El administrador no puede realizar reservas', 403);
        const product = decode(b.product_id, 'product');
        if (product.input.alojamientoId !== b.accommodation_id)
          throw new HttpException('La cotizacion no corresponde al alojamiento', 422);
        return res.json(
          wrap({
            order_preview_id: token(
              { userId: user.id, input: product.input, quote: product.quote },
              'preview',
            ),
            total_price: product.quote.precioTotalCotizado,
            checkin: product.input.fechaInicio,
            checkout: product.input.fechaFin,
            nights: product.quote.nochesEstancia,
          }),
        );
      }
      if (path === '/orders/create') {
        if (user.role === 'admin')
          throw new HttpException('El administrador no puede realizar reservas', 403);
        const preview = decode(b.order_preview_id, 'preview');
        if (preview.userId !== user.id) throw new HttpException('Cotizacion de otra cuenta', 403);
        const d = b.customer_details || {};
        const created = await remote(
          '/alojamientos/orders/create',
          {
            ...preview.input,
            cotizacionId: preview.quote.cotizacionId,
            totalPagar: preview.quote.precioTotalCotizado,
            huespedTitular: {
              nombreCompleto: [d.first_name, d.last_name].filter(Boolean).join(' '),
              email: user.email,
              tipoDocumento: d.tipoDocumento,
              identificacion: d.identificacion,
              telefono: d.telefono,
            },
          },
          'POST',
          user,
          key,
        );
        return res.status(201).json(order(created));
      }
      if (path === '/orders' || path === '/admin/orders')
        return res.json(wrap((await pages('/alojamientos/orders', user)).map(order)));
      const oMatch = path.match(/^\/orders\/([^/]+)(?:\/(cancel|invoice|review))?$/);
      if (oMatch) {
        const id = encodeURIComponent(oMatch[1]),
          o = await remote('/alojamientos/orders/' + id, undefined, 'GET', user);
        if (oMatch[2] === 'cancel') {
          await remote(
            '/alojamientos/orders/' + id + '/cancel',
            { solicitadoPor: 'CLIENTE' },
            'POST',
            user,
            key,
          );
          return res.json(
            order(await remote('/alojamientos/orders/' + id, undefined, 'GET', user)),
          );
        }
        if (oMatch[2] === 'invoice') return res.json(invoice(o));
        if (oMatch[2] === 'review')
          return res.status(201).json(
            await remote(
              '/alojamientos/' + encodeURIComponent(o.alojamientoId) + '/resenas',
              {
                reservaId: o.orderId,
                calificacionGlobal: Number(b.puntuacion),
                comentario: b.comentario,
              },
              'POST',
              user,
            ),
          );
        return res.json(order(o));
      }
      if (path === '/admin/integracion/reservas') {
        const data = await remote('/alojamientos/admin/web/operaciones', undefined, 'GET', user);
        return res.json(
          wrap(
            data.orders.map((o: any) => ({
              ...order(o),
              cancellation: data.cancellations.find((x: any) => x.order_id === o.orderId),
              unitCount: data.rooms.filter((r: any) => r.hotel_id === o.alojamientoId && r.active)
                .length,
              rooms: data.rooms
                .filter((r: any) =>
                  data.assignments.some((a: any) => a.order_id === o.orderId && a.room_id === r.id),
                )
                .map((r: any) => ({ id: r.id, number: r.room_number, type: r.type_code })),
            })),
          ),
        );
      }
      if (path === '/admin/integracion/habitaciones')
        return res.json(
          await remote('/alojamientos/admin/web/operaciones', undefined, 'GET', user),
        );
      if (path === '/admin/integracion/reintentar')
        return res.json(await remote('/alojamientos/admin/recepcion/reintentar', {}, 'POST', user));
      if (path === '/admin/integracion/estado')
        return res.json({
          health: await remote('/alojamientos/health'),
          stock: await remote('/alojamientos/admin/stock/status', undefined, 'GET', user),
          notificaciones: await remote(
            '/alojamientos/admin/recepcion/notificaciones',
            undefined,
            'GET',
            user,
          ),
        });
      const reception = path.match(
        /^\/admin\/integracion\/reservas\/([^/]+)\/(checkin|checkout|early)$/,
      );
      if (reception) {
        const id = encodeURIComponent(reception[1]);
        return res.json(
          await remote(
            reception[2] !== 'early'
              ? '/alojamientos/admin/recepcion/' + id + '/' + reception[2]
              : '/alojamientos/orders/' +
                  id +
                  (reception[2] === 'early' ? '/early-checkin' : '/checkout'),
            b,
            reception[2] === 'early' ? 'PUT' : 'POST',
            user,
          ),
        );
      }
      if (path === '/admin/integracion/limpieza') {
        if (method === 'GET')
          return res.json(await remote('/alojamientos/admin/web/limpieza', undefined, 'GET', user));
        return res.json(
          await remote(
            '/alojamientos/admin/cleaning/' + encodeURIComponent(b.id),
            {},
            'POST',
            user,
          ),
        );
      }
      if (path === '/admin/integracion/clientes') {
        const query = new URLSearchParams();
        if (req.query.email) query.set('email', String(req.query.email));
        if (req.query.identificacion) query.set('identificacion', String(req.query.identificacion));
        return res.json(await remote('/clientes?' + query, undefined, 'GET', user));
      }
      const stock = path.match(/^\/admin\/integracion\/inventario\/([^/]+)$/);
      if (stock)
        return res.json(
          await remote(
            '/alojamientos/' +
              encodeURIComponent(stock[1]) +
              '/inventario?' +
              new URLSearchParams({
                desde: String(req.query.desde),
                hasta: String(req.query.hasta),
              }),
            undefined,
            'GET',
            user,
          ),
        );
      if (path === '/admin/erp/facturas') {
        const orders = await pages('/alojamientos/orders', user);
        return res.json(
          orders.map((o) => ({
            ...invoice(o),
            reserva_id: o.orderId,
            localizador: o.codigoReserva,
            nombre_cliente: o.huespedTitular.nombreCompleto,
          })),
        );
      }
      if (path === '/me/reviews' || path === '/admin/erp/resenas') {
        return res.json(await remote('/alojamientos/web/resenas', undefined, 'GET', user));
      }
      throw new HttpException('Operacion integrada no disponible', 404);
    } catch (error: any) {
      const status = error instanceof HttpException ? error.getStatus() : 500;
      const data = error instanceof HttpException ? error.getResponse() : {};
      res
        .status(status)
        .type('application/problem+json')
        .json({
          status,
          detail:
            typeof data === 'string'
              ? data
              : (data as any).message || 'Error en la integracion web',
          code: (data as any)?.code,
          instance: req.path,
        });
    }
  });
  return router;
}
