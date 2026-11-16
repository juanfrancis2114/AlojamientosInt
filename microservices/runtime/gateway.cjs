const { AsyncLocalStorage } = require('node:async_hooks');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const {
  rpc,
  config,
  services,
  fail,
  uuid,
  nights,
  Decimal,
  paginate,
  hash,
  Problem,
} = require('./shared.cjs');
module.exports = () => {
  const storage = new AsyncLocalStorage(),
    context = () => storage.getStore() || {};
  const healthPeriod=Number(process.env.HEALTH_CACHE_MS||0);
  let healthSnapshot,healthRefreshing=false;
  async function readDependencies(ctx){const [result,delivery]=await Promise.all([Promise.all(services.map(s=>rpc(s,'health',{},ctx))),rpc('ms_inventory','deliveries',{},ctx)]);return {result,degraded:delivery.some(d=>d.attempts>0&&['rest','rabbitmq'].filter(c=>(process.env.STOCK_CHANNELS||'').split(',').includes(c)).some(c=>!d[c]))};}
  async function refreshHealth(){if(healthRefreshing)return;healthRefreshing=true;try{healthSnapshot={...(await readDependencies({correlation:uuid(),timeoutMs:2500})),at:Date.now()};}catch(error){healthSnapshot={error,at:Date.now()};}finally{healthRefreshing=false;}}
  if(healthPeriod>=500&&healthPeriod<=5000){void refreshHealth();setInterval(refreshHealth,healthPeriod).unref();}
  const secure = (a, b) => {
    const x = Buffer.from(a || ''),
      y = Buffer.from(b || '');
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  };
  const facade = {
    enabled: true,
    stockDegraded: false,
    database: {
      db: {
        manager: {},
        query: async () => {if(healthPeriod>=500&&healthPeriod<=5000){if(!healthSnapshot||Date.now()-healthSnapshot.at>healthPeriod*3)throw Error('Dependency status not fresh');if(healthSnapshot.error)throw healthSnapshot.error;facade.stockDegraded=healthSnapshot.degraded;return healthSnapshot.result;}const snapshot=await readDependencies(context());facade.stockDegraded=snapshot.degraded;return snapshot.result;},
      },
    },
    channels: () =>
      ['rest', 'rabbitmq'].filter((c) => (process.env.STOCK_CHANNELS || '').split(',').includes(c)),
    auth(req, scope) {
      let actor;
      if(req.headers['x-web-user-token']){
        try{
          if((process.env.WEB_BRIDGE_SECRET||'').length<32)throw Error();
          const claims=jwt.verify(req.headers['x-web-user-token'],process.env.WEB_BRIDGE_SECRET,{algorithms:['HS256'],issuer:'kawsay-web-bridge',audience:'alojamientos'});
          if(!claims.sub?.startsWith('web:')||!['admin','customer'].includes(claims.role)||typeof claims.email!=='string')throw Error();
          actor={sub:claims.sub,email:claims.email.toLowerCase(),name:claims.name,roles:[claims.role==='admin'?'ADMIN':'CLIENTE'],scope:claims.role==='admin'?'alojamientos:read alojamientos:book alojamientos:cancel alojamientos:inventory alojamientos:checkin alojamientos:admin':'alojamientos:read alojamientos:book alojamientos:cancel'};
        }catch{fail(401,'UNAUTHORIZED','Identidad web no valida');}
      }else if (req.headers['x-api-key']) {
        if (!secure(req.headers['x-api-key'], config.apiKey))
          fail(401, 'UNAUTHORIZED', 'API key inválida');
        actor = {
          sub: 'booking-key',
          roles: ['SERVICE'],
          scope:
            'alojamientos:read alojamientos:book alojamientos:cancel alojamientos:inventory alojamientos:checkin alojamientos:admin',
        };
      } else {
        try {
          actor = jwt.verify(
            (req.headers.authorization || '').replace(/^Bearer /, ''),
            config.jwtSecret,
            { algorithms: ['HS256'], issuer: 'kawsay-microservices', audience: 'alojamientos' },
          );
        } catch {
          fail(401, 'UNAUTHORIZED', 'Token requerido');
        }
      }
      if (scope && !actor.scope?.split(' ').includes(scope))
        fail(403, 'INSUFFICIENT_SCOPE', 'Scope insuficiente', { scopes_requeridos: [scope] });
      context().actor = actor;
      return actor;
    },
    token(b, authorization) {
      let id = b.client_id,
        secret = b.client_secret;
      if (authorization?.startsWith('Basic ')) {
        const value = Buffer.from(authorization.slice(6), 'base64').toString(),
          i = value.indexOf(':');
        id = value.slice(0, i);
        secret = value.slice(i + 1);
      }
      if (b.grant_type !== 'client_credentials')
        fail(400, 'VALIDATION_FAILED', 'Grant no soportado');
      if (!secure(id, config.clientId) || !secure(secret, config.clientSecret))
        fail(401, 'UNAUTHORIZED', 'Credenciales inválidas');
      const scopes =
          process.env.OAUTH_SCOPES ||
          'alojamientos:read alojamientos:book alojamientos:cancel alojamientos:inventory alojamientos:checkin alojamientos:admin',
        scope = b.scope || scopes;
      if (scope.split(' ').some((s) => !scopes.split(' ').includes(s)))
        fail(403, 'INSUFFICIENT_SCOPE', 'Scope inválido');
      return {
        access_token: jwt.sign({ scope, roles: ['SERVICE'] }, config.jwtSecret, {
          algorithm: 'HS256',
          subject: id,
          issuer: 'kawsay-microservices',
          audience: 'alojamientos',
          expiresIn: 900,
        }),
        token_type: 'Bearer',
        expires_in: 900,
        scope,
      };
    },
    catalog: (b) => rpc('ms_catalog', 'list', b, context()),
    detail: (hotel) => rpc('ms_catalog', 'detail', { hotel }, context()),
    async rooms(hotel) {
      const result = await rpc('ms_rooms', 'list', { hotel }, context());
      for (const room of result.habitaciones) {
        const p = await rpc('ms_pricing', 'plans', { hotel, type: room.codigo }, context());
        room.planesTarifa = p.plans;
        room.precioBaseNoche =
          p.plans.find((p) => p.esPlanPorDefecto)?.precioBaseNoche || room.precioBaseNoche;
      }
      return result;
    },
    quote: (b) => rpc('ms_pricing', 'quote', b, context()),
    async search(b) {
      nights(b.fechaInicio, b.fechaFin);
      const list = await rpc('ms_catalog', 'list', { destino: b.destino, limit: 50 }, context()),
        data = [];
      for (const h of list.data) {
        if (b.estrellasMinimas > h.estrellas || (b.permitePaquete && !h.permitePaquete)) continue;
        let quote;
        try {
          quote = await this.quote({
            alojamientoId: h.id,
            tipoHabitacionCodigo: 'SUITE_DELUXE',
            fechaInicio: b.fechaInicio,
            fechaFin: b.fechaFin,
            cantidadHabitaciones: b.habitaciones || 1,
            ocupantes: {
              adultos: b.adultos,
              ninos: b.ninos || 0,
              ...(b.edadesNinos ? { edadesNinos: b.edadesNinos } : {}),
            },
            ...(b.currency ? { currency: b.currency } : {}),
            ...(b.regimen ? { regimenSeleccionado: b.regimen } : {}),
          });
        } catch (e) {
          if (['CAPACITY_EXCEEDED','RESTRICTION_VIOLATED','OUT_OF_STOCK'].includes(e.code)) continue;
          throw e;
        }
        if (
          quote.estaDisponible &&
          (!b.precioMaximo || new Decimal(quote.precioTotalCotizado).lte(b.precioMaximo))
        )
          data.push({ ...h, precioTotalEstancia: quote.precioTotalCotizado });
      }
      return { request_id: uuid(), ...paginate(data, { limit: 50 }) };
    },
    async snapshot(hotel, start, end) {
      const result = await rpc('ms_inventory', 'snapshot', { hotel, start, end }, context());
      delete result.remaining;
      const plans = await rpc('ms_pricing', 'plans', { hotel, type: 'SUITE_DELUXE' }, context());
      for (const row of result.noches)
        row.tarifas = plans.plans.map((p) => ({
          planTarifaCodigo: p.codigo,
          precioNoche: p.precioBaseNoche,
        }));
      result.hash = hash(result.noches);
      return result;
    },
    mutate: (action, ref, body, key, actor, correlation) =>
      rpc('ms_orders', action, { ref, body:action==='create'&&context().guestClientId?{...body,client_id:context().guestClientId}:body, key }, { ...context(), actor, correlation }),
    resolve: (_em, ref, actor) => rpc('ms_orders', 'get', { ref }, { ...context(), actor }),
    view: (o) => o,
    orders: (b, actor) => rpc('ms_orders', 'list', b, { ...context(), actor }),
    promotion: () => rpc('ms_pricing', 'promotion', {}, context()),
    setPromotion: (b) => rpc('ms_pricing', 'setPromotion', b, context()),
    feed: (b) => rpc('ms_orders', 'feed', b, context()),
    reception: (action, ref, body, actor, correlation) =>
      rpc(
        'ms_reception',
        { setEarlyCheckin: 'early', checkInOrder: 'checkin', checkOutOrder: 'checkout' }[action],
        { ref, body },
        { ...context(), actor, correlation },
      ),
    reviews: (hotel, b) => rpc('ms_catalog', 'reviews', { hotel, ...b }, context()),
    async review(hotel, b, actor) {
      const order = await rpc('ms_orders', 'get', { ref: b.reservaId }, { ...context(), actor });
      if (order.estado !== 'CHECKED_OUT')
        fail(409, 'INVALID_STATE_TRANSITION', 'Reseña exige checkout');
      if (order.alojamientoId !== hotel) fail(422, 'VALIDATION_FAILED', 'Hotel no coincide');
      return rpc(
        'ms_catalog',
        'review',
        { hotel, ...b, orderId: order.orderId, subject: actor.sub },
        context(),
      );
    },
    block: (b, correlation) =>
      rpc(
        'ms_inventory',
        'block',
        {
          hotel: b.alojamientoId,
          start: b.fechaInicio,
          end: b.fechaFin,
          quantity: b.cantidadHabitaciones,
          eventId: uuid(),
        },
        { ...context(), correlation },
      ),
    unblock: (id, correlation) =>
      rpc('ms_inventory', 'unblock', { ids: [id] }, { ...context(), correlation }),
    async loadStock(b, correlation) {
      const hotels = await rpc('ms_catalog', 'list', { limit: 50 }, context());
      for (const h of hotels.data)
        await rpc(
          'ms_inventory',
          'load',
          { hotel: h.id, start: b.desde, end: b.hasta },
          { ...context(), correlation },
        );
      return { noches: nights(b.desde, b.hasta, { past: true }).length };
    },
    records: () => rpc('ms_inventory', 'deliveries', {}, context()),
    finishCleaning: (id) => rpc('ms_housekeeping', 'complete', { id }, context()),
  };
  const { CanonicalProblem } = require('../../dist/modules/alojamientos/canonical-contract.js');
  const adapt = (error) => {
    if (error instanceof Problem)
      throw new CanonicalProblem(error.status, error.code, error.message, error.extra);
    throw error;
  };
  for (const [key, fn] of Object.entries(facade))
    if (typeof fn === 'function')
      facade[key] = function (...args) {
        try {
          const result = fn.apply(this, args);
          return result?.then ? result.catch(adapt) : result;
        } catch (error) {
          return adapt(error);
        }
      };
  const { canonicalRouter } = require('../../dist/modules/alojamientos/canonical-router.js');
  const router=require('express').Router();
  router.use(require('express').json({limit:'128kb'}));
  router.use(async(req,res,next)=>{
    try{
      if(req.path==='/alojamientos/admin/propiedades'&&req.method==='POST'){
        const actor=facade.auth(req,'alojamientos:admin');
        const result=await rpc('ms_catalog','provision',{body:req.body,key:req.headers['idempotency-key']},{...context(),actor,timeoutMs:30000});
        res.set('Cache-Control','no-store');res.set('Location',result.catalogoUrl);
        if(result.replayed)res.set('Idempotent-Replayed','true');
        return res.status(result.replayed?200:201).json(result);
      }
      if(req.path==='/alojamientos/admin/web/propiedades'&&req.method==='GET'){
        const actor=facade.auth(req,'alojamientos:admin');return res.json({data:await rpc('ms_catalog','adminList',{}, {...context(),actor})});
      }
      const webHotel=req.path.match(/^\/alojamientos\/admin\/web\/propiedades\/([^/]+)(?:\/(gallery))?$/);
      if(webHotel){
        const actor=facade.auth(req,'alojamientos:admin'),hotel=decodeURIComponent(webHotel[1]);
        if(webHotel[2]==='gallery'&&req.method==='PUT')return res.json(await rpc('ms_catalog','gallery',{hotel,images:req.body.imagenes},{...context(),actor}));
        if(req.method!=='PATCH')fail(405,'VALIDATION_FAILED','Metodo no permitido');
        const old=await rpc('ms_catalog','adminGet',{hotel},context());
        for(const [field,value]of Object.entries({capacidadAdultos:old.capacidadAdultos,capacidadNinos:old.capacidadNinos}))if(req.body[field]!==undefined&&Number(req.body[field])!==value)fail(409,'CONFLICT','La ocupacion por habitacion no se puede cambiar desde este formulario');
        if(req.body.habitaciones!==undefined)await rpc('ms_inventory','resize',{hotel,count:Number(req.body.habitaciones)},{...context(),actor,timeoutMs:15000});
        if(req.body.precioPorNoche!==undefined)await rpc('ms_pricing','setBase',{hotel,price:String(req.body.precioPorNoche)},context());
        return res.json(await rpc('ms_catalog','update',{hotel,body:req.body},{...context(),actor}));
      }
      if(req.path==='/alojamientos/admin/web/limpieza'&&req.method==='GET'){const actor=facade.auth(req,'alojamientos:admin');return res.json(await rpc('ms_housekeeping','tasks',{}, {...context(),actor}));}
      if(req.path==='/alojamientos/admin/web/operaciones'&&req.method==='GET'){
        const actor=facade.auth(req,'alojamientos:admin'),ctx={...context(),actor};
        const [rooms,readiness,operations,assignments]=await Promise.all([rpc('ms_rooms','all',{},ctx),rpc('ms_housekeeping','roomStates',{},ctx),rpc('ms_orders','operations',{},ctx),rpc('ms_inventory','assignments',{},ctx)]);
        res.set('Cache-Control','no-store');return res.json({rooms:rooms.rooms,types:rooms.types,readiness:readiness.rooms,assignments,...operations});
      }
      if(req.path==='/alojamientos/admin/recepcion/reintentar'&&req.method==='POST'){
        const actor=facade.auth(req,'alojamientos:admin');return res.json(await rpc('ms_reception','retryNotifications',{}, {...context(),actor}));
      }
      if(req.path==='/alojamientos/web/resenas'&&req.method==='GET'){const actor=facade.auth(req,'alojamientos:read');return res.json(await rpc('ms_catalog','myReviews',{}, {...context(),actor}));}
      const reply=req.path.match(/^\/alojamientos\/admin\/web\/resenas\/([^/]+)$/);if(reply&&req.method==='PATCH'){const actor=facade.auth(req,'alojamientos:admin');return res.json(await rpc('ms_catalog','reply',{id:reply[1],text:req.body.respuesta},{...context(),actor}));}
      if(req.path==='/alojamientos/admin/web/geocode'&&req.method==='POST'){const actor=facade.auth(req,'alojamientos:admin');return res.json(await rpc('ms_catalog','geocode',req.body,{...context(),actor}));}
      if(req.path==='/clientes'&&['GET','POST'].includes(req.method)){
        facade.auth(req,req.method==='GET'?'alojamientos:read':'alojamientos:book');
        const result=await rpc('ms_clients',req.method==='GET'?'find':'create',req.method==='GET'?req.query:req.body,context());
        res.set('Cache-Control','no-store');
        if(req.method==='GET'){delete result.created;return res.json(result);}
        return res.status(result.created?201:200).json({client_id:result.client_id});
      }
      if(req.path==='/alojamientos/admin/recepcion/reservas'&&req.method==='GET'){
        const actor=facade.auth(req,'alojamientos:admin');res.set('Cache-Control','no-store');
        const orders={data:[]};let page=1;for(;;){const result=await rpc('ms_orders','list',{limit:50,page},{...context(),actor});orders.data.push(...result.data);if(!result.metadata?.has_next)break;page++;if(page>100)fail(422,'VALIDATION_FAILED','Usa filtros para consultar mas reservas');}return res.json(orders);
      }
      const physical=req.path.match(/^\/alojamientos\/admin\/recepcion\/([^/]+)\/(checkin|checkout)$/);
      if(physical&&req.method==='POST'){
        const actor=facade.auth(req,'alojamientos:admin');
        const result=await rpc('ms_reception',physical[2]==='checkout'?'physicalCheckout':'physical',{ref:decodeURIComponent(physical[1]),body:req.body},{...context(),actor,timeoutMs:15000});
        res.set('Cache-Control','no-store');return res.json(result);
      }
      if(req.path==='/alojamientos/admin/recepcion/notificaciones'&&req.method==='GET'){
        const actor=facade.auth(req,'alojamientos:admin');res.set('Cache-Control','no-store');
        return res.json(await rpc('ms_reception','notificationStatus',{orderId:req.query.order_id},{...context(),actor}));
      }
      if(req.method==='POST'&&req.path==='/alojamientos/orders/create'&&req.body?.client_id!==undefined){
        if(typeof req.body.client_id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.body.client_id))fail(400,'VALIDATION_FAILED','client_id debe ser UUID v4');
        context().guestClientId=req.body.client_id;delete req.body.client_id;
      }
      next();
    }catch(e){
      res.status(e.status||500).type('application/problem+json').json({type:'about:blank',title:e.code||'INTERNAL_ERROR',status:e.status||500,code:e.code||'INTERNAL_ERROR',detail:e.status?e.message:'Error interno',instance:req.path});
    }
  });
  router.use(canonicalRouter(facade));
  const handler = router;
  return (req, res, next) =>
    storage.run({ correlation: req.headers['x-correlation-id'] || uuid(),priceChannel:(process.env.WEB_BRIDGE_SECRET||'').length>=32&&secure(req.headers['x-web-bridge-channel'],crypto.createHmac('sha256',process.env.WEB_BRIDGE_SECRET).update('kawsay-web-pricing').digest('hex'))?'web':'booking',...(process.env.INTEGRATION_RPC_TIMEOUT_MS?{timeoutMs:Math.min(30000,Math.max(2500,Number(process.env.INTEGRATION_RPC_TIMEOUT_MS)||2500))}:{}) }, () =>
      handler(req, res, next),
    );
};
