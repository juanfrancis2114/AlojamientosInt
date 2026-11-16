const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  assert = require('node:assert/strict');
const { spawn } = require('node:child_process'),
  { randomUUID } = require('node:crypto'),
  { setTimeout: delay } = require('node:timers/promises');
const dir = path.resolve('data/microservices-test-' + randomUUID());
process.env.INTEGRATION_DATA_DIR = dir;
const { config, services } = require('../microservices/runtime/shared.cjs');
const YAML = require('yaml'),
  Ajv = require('ajv'),
  addFormats = require('ajv-formats');
const contract = YAML.parse(
    fs.readFileSync('contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml', 'utf8'),
  ),
  ajv = new Ajv({ strict: false });
addFormats(ajv);
ajv.addSchema({ $id: 'micro', components: contract.components });
const running = new Map(),
  base = 'http://127.0.0.1:4210/api/v2',
  amqpFile = path.join(dir, 'amqp.jsonl');
let checks = 0,
  mock,
  restAttempts = 0;
const deliveries = [];
const checkinDeliveries=[];let checkinAttempts=0;
function check(ok, text) {
  assert.ok(ok, text);
  checks++;
  console.log('OK ' + text);
}
function schema(name, value) {
  const v = ajv.getSchema('micro#/components/schemas/' + name);
  assert.ok(v(value), name + JSON.stringify(v.errors));
  checks++;
}
async function api(route, body, headers = {}, method = body === undefined ? 'GET' : 'POST') {
  const start = performance.now(),
    r = await fetch(base + route, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-API-Key': config.apiKey, ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return {
    status: r.status,
    body: await r.json(),
    headers: r.headers,
    ms: performance.now() - start,
  };
}
async function command(service, action, input = {}) {
  const port = 4211 + services.indexOf(service),
    r = await fetch('http://127.0.0.1:' + port + '/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': config.internalKey },
      body: JSON.stringify({
        action,
        input,
        context: { correlation: randomUUID(), actor: { sub: 'booking-key', roles: ['SERVICE'] } },
      }),
    });
  return { status: r.status, body: await r.json() };
}
async function launch(service, stockUrl) {
  const record = { logs: '', child: null },
    port = service === 'gateway' ? 4210 : 4211 + services.indexOf(service);
  record.child = spawn(
    process.execPath,
    ['--require', './test/fixtures/amqp-confirm.cjs', 'microservices/runtime/main.cjs', service],
    {
      env: {
        ...process.env,
        SERVICE_NAME: service,
        PORT: String(port),
        INTEGRATION_INTERNAL_PORT: '4211',
        DATABASE_URL: '',
        NODE_ENV: 'development',
        SEED_DEMO: 'true',
        INTEGRATION_DATA_DIR: dir,
        NODE_ID: 'NODE_ALO_KAWSAY_TEST',
        STOCK_CHANNELS: 'rest,rabbitmq',
        BOOKING_REST_STOCK_URL: stockUrl,
        BOOKING_API_KEY: config.apiKey,
        RABBITMQ_URL: 'amqp://test-only',
        API_KEY: config.apiKey,
        AMQP_TEST_FILE: amqpFile,
        STOCK_POLL_MS: '100',
        BOOKING_CHECKIN_URL_TEMPLATE:stockUrl.replace('/stock','/checkin/{external_order_id}'),
        BOOKING_CHECKIN_API_KEY:config.apiKey,
        CHECKIN_POLL_MS:'100',
        WEB_BRIDGE_SECRET:'test-web-bridge-secret-at-least-32-characters',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  record.child.stdout.on('data', (b) => (record.logs += b));
  record.child.stderr.on('data', (b) => (record.logs += b));
  running.set(service, record);
  for (let i = 0; i < 120; i++) {
    if (record.child.exitCode !== null) throw Error(service + ' no inició: ' + record.logs);
    try {
      if ((await fetch('http://127.0.0.1:' + port + '/health')).ok) return;
    } catch {}
    await delay(300);
  }
  throw Error('Timeout ' + service + record.logs);
}
async function stop(service) {
  const record = running.get(service);
  if (record && record.child.exitCode === null && record.child.signalCode === null) {
    const closed = new Promise((r) => record.child.once('exit', r));
    record.child.kill();
    const timer=setTimeout(()=>record.child.kill('SIGKILL'),5000);
    await closed;
    clearTimeout(timer);
  }
}
(async () => {
  try {
    mock = http.createServer(async (req, res) => {
      let data = '';
      for await (const x of req) data += x;
      if(req.url.startsWith('/checkin/')){
        checkinAttempts++;res.setHeader('Content-Type','application/json');
        if(req.headers['x-api-key']!==config.apiKey||checkinAttempts===1){res.writeHead(401);res.end('{"error":"Unauthorized"}');return;}
        checkinDeliveries.push({body:JSON.parse(data),key:req.headers['idempotency-key']});res.end('{"success":true}');return;
      }
      restAttempts++;
      res.setHeader('Content-Type', 'application/json');
      if (restAttempts === 1) {
        res.writeHead(503);
        res.end('{"success":false}');
        return;
      }
      deliveries.push(JSON.parse(data));
      res.end('{"success":true}');
    });
    await new Promise((r) => mock.listen(0, '127.0.0.1', r));
    const stockUrl = 'http://127.0.0.1:' + mock.address().port + '/stock';
    for (const name of services) await launch(name, stockUrl);
    await launch('gateway', stockUrl);
    let r = await api('/alojamientos/health');
    check(r.status === 200 && r.ms < 1000, 'Health agrega ocho procesos de dominio independientes <1s');
    schema('AlojamientosHealthResponseV2', r.body);
    for (const name of services) {
      check(
        fs.existsSync(path.join(dir, name, 'PG_VERSION')),
        'Base PostgreSQL exclusiva de ' + name,
      );
    }
    const direct = await fetch('http://127.0.0.1:4213/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'snapshot' }),
    });
    check(direct.status === 401, 'Puertos internos exigen credencial');
    r = await api('/alojamientos', undefined, { 'X-API-Key': '' });
    check(r.status === 200, 'Catálogo público');
    schema('AlojamientoListResponseV2', r.body);
    const hotel = r.body.data[0].id;
    const guestProfile={nombre:'Cliente Ejemplo',email:'cliente@example.com',identificacion:'AB1234567',telefono:'+593991234567'};
    check((await api('/clientes?email=cliente@example.com&identificacion=AB1234567')).status===404,'Huesped inexistente devuelve404');
    check((await api('/clientes',guestProfile,{'X-API-Key':'clave-incorrecta'})).status===401,'Clientes protege datos con API key');
    const profiles=await Promise.all(Array.from({length:4},()=>api('/clientes',guestProfile)));
    check(profiles.filter(p=>p.status===201).length===1&&new Set(profiles.map(p=>p.body.client_id)).size===1,'Altas concurrentes crean una sola ficha con un client_id real');
    const guestClientId=profiles[0].body.client_id;
    check((await api('/clientes?email=CLIENTE%40example.com&identificacion=AB1234567')).body.client_id===guestClientId,'Consulta normaliza correo y conserva identidad');
    check((await api('/clientes',{...guestProfile,identificacion:'XY7654321'})).status===409,'Correo y documento contradictorios no duplican identidad');
    const start = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      end = new Date(Date.parse(start) + 2 * 86400000).toISOString().slice(0, 10),
      input = {
        alojamientoId: hotel,
        tipoHabitacionCodigo: 'SUITE_DELUXE',
        fechaInicio: start,
        fechaFin: end,
        ocupantes: { adultos: 2, ninos: 0 },
      };
    r = await api('/alojamientos/availability', input);
    check(r.status === 200, 'Cotización compone precios, habitaciones e inventario');
    schema('AvailabilityResponseV2', r.body);
    check(r.body.precioTotalCotizado === '280.00', 'Dinero e impuestos exactos');
    const quote = r.body;
    check(
      Math.abs(Date.parse(quote.tarifaValidaHasta) - Date.now() - 1800000) < 5000,
      'Cotización30min sin retener cupo',
    );
    r = await api('/oauth/token', {
      grant_type: 'client_credentials',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      scope: 'alojamientos:read',
    });
    check(r.status === 200, 'OAuth client credentials');
    const token = r.body.access_token;
    const order = {
      ...input,
      client_id:guestClientId,
      cotizacionId: quote.cotizacionId,
      totalPagar: quote.precioTotalCotizado,
      saga_id: 'micro-test-' + randomUUID(),
      payment_reference: 'BKG-763424',
      huespedTitular: {
        nombreCompleto: 'Cliente Ejemplo',
        tipoDocumento: 'PASAPORTE',
        identificacion: 'AB1234567',
        email: 'cliente@example.com',
        telefono: '+593991234567',
      },
    };
    check(
      (
        await api('/alojamientos/orders/create', order, {
          'X-API-Key': '',
          Authorization: 'Bearer ' + token,
          'Idempotency-Key': randomUUID(),
        })
      ).status === 403,
      'Scope read no permite comprar',
    );
    const key = randomUUID();
    r = await api('/alojamientos/orders/create', order, { 'Idempotency-Key': key });
    check(r.status === 201 && r.ms <= 3000, 'Saga entre bases independientes201 <=3000ms');
    schema('OrderDetailV2', r.body);
    const created = r.body;
    const webToken=(role,email)=>require('jsonwebtoken').sign({role,email,name:'Cliente Ejemplo'},'test-web-bridge-secret-at-least-32-characters',{algorithm:'HS256',issuer:'kawsay-web-bridge',audience:'alojamientos',subject:'web:test-account',expiresIn:60});
    const ownWeb={'X-Web-User-Token':webToken('customer','cliente@example.com')};
    check((await api('/alojamientos/orders/'+created.orderId,undefined,ownWeb)).status===200,'Sesion web firmada consulta su reserva creada desde Booking');
    check((await api('/alojamientos/orders/'+created.orderId,undefined,{'X-Web-User-Token':webToken('customer','otro@example.com')})).status===403,'Sesion web no consulta reservas de otro correo');
    check((await api('/alojamientos/admin/web/propiedades',undefined,ownWeb)).status===403,'Cliente de la web no administra propiedades');
    check((await api('/alojamientos/orders',undefined,{'X-Web-User-Token':'token-alterado'})).status===401,'API key del puente no permite ignorar una identidad web manipulada');
    check((await api('/alojamientos/admin/web/propiedades',undefined,{'X-Web-User-Token':webToken('admin','admin@example.com')})).status===200,'Administrador web consulta propiedades sin exponer API key');
    r = await api('/alojamientos/orders/create', order, { 'Idempotency-Key': key });
    check(
      r.status === 201 && r.headers.get('idempotent-replayed') === 'true',
      'Replay compra sin doble consumo',
    );
    assert.deepEqual(r.body, created);
    checks++;
    check(
      (
        await api(
          '/alojamientos/orders/create',
          { ...order, saga_id: 'different' },
          { 'Idempotency-Key': key },
        )
      ).body.code === 'IDEMPOTENCY_KEY_REUSED',
      'Misma clave distinto cuerpo422',
    );
    const full = { ...input, cantidadHabitaciones: 2 },
      fq = await api('/alojamientos/availability', full);
    r = await api(
      '/alojamientos/orders/create',
      { ...order, ...full, payment_reference: undefined, cotizacionId: undefined, totalPagar: fq.body.precioTotalCotizado },
      { 'Idempotency-Key': randomUUID() },
    );
    check(r.status === 409 && r.body.code === 'OUT_OF_STOCK', 'No sobrevende habitaciones');
    schema('ProblemDetails', r.body);
    const cancelKey = randomUUID(),
      cancelBody = { solicitadoPor: 'SAGA_ORCHESTRATOR' };
    r = await api('/alojamientos/orders/' + created.external_order_id + '/cancel', cancelBody, {
      'Idempotency-Key': cancelKey,
    });
    check(
      r.status === 200 && r.body.montoReembolsado === created.total,
      'Compensación100% y liberación remota',
    );
    schema('CancelOrderResponseV2', r.body);
    const cancellation = r.body;
    check(/^REF-HTL-[0-9]{5,10}$/.test(cancellation.codigoReembolso)&&typeof cancellation.montoReembolsado==='string'&&typeof cancellation.penalidad==='string','Cancelacion devuelve reembolso estable y Money como strings');
    r = await api('/alojamientos/orders/' + created.orderId + '/cancel', cancelBody, {
      'Idempotency-Key': cancelKey,
    });
    assert.deepEqual(r.body, cancellation);
    checks++;
    for(const alias of [created.codigoReserva,'BKG-763424']){
      const repeated=await api('/alojamientos/orders/'+alias+'/cancel',{solicitadoPor:'CLIENTE',motivo:'Cancelada por el cliente desde Booking'},{'Idempotency-Key':randomUUID()});
      check(repeated.status===200&&repeated.body.yaCancelada===true&&repeated.body.codigoReembolso===cancellation.codigoReembolso,'Cancelar por '+(alias.startsWith('BKG')?'BKG recibido':'codigoReserva')+' conserva reembolso sin duplicar cupos');
    }
    for(const alias of [randomUUID(),'ORD-HTL-INEXISTENTE','BKG-INEXISTENTE']){const missing=await api('/alojamientos/orders/'+alias+'/cancel',{solicitadoPor:'CLIENTE'},{'Idempotency-Key':randomUUID()});check(missing.status===404&&missing.body.code==='NOT_FOUND','Referencia inexistente devuelve404 sin error500');}
    check((await api('/alojamientos/orders/'+created.orderId+'/cancel',{campoNoPermitido:true},{'Idempotency-Key':randomUUID()})).status===400,'Cancelacion rechaza campos fuera del contrato');
    check((await api('/alojamientos/orders/'+created.orderId+'/cancel',{}, {'Idempotency-Key':'no-es-uuid'})).status===400,'Cancelacion exige Idempotency-Key UUIDv4');
    check((await api('/alojamientos/orders/'+created.orderId+'/cancel',{}, {'Idempotency-Key':randomUUID(),'X-API-Key':''})).status===401,'Cancelacion exige autenticacion');
    const two = await Promise.all([
      api(
        '/alojamientos/orders/create',
        { ...order, ...full, cotizacionId: undefined, totalPagar: fq.body.precioTotalCotizado },
        { 'Idempotency-Key': randomUUID() },
      ),
      api(
        '/alojamientos/orders/create',
        { ...order, ...full, cotizacionId: undefined, totalPagar: fq.body.precioTotalCotizado },
        { 'Idempotency-Key': randomUUID() },
      ),
    ]);
    check(
      two.filter((x) => x.status === 201).length === 1 &&
        two.filter((x) => x.body.code === 'OUT_OF_STOCK').length === 1,
      'Dos compras concurrentes: solo una obtiene el último cupo',
    );
    const winner = two.find((x) => x.status === 201).body;
    const clientCancellation=await api('/alojamientos/orders/'+winner.orderId+'/cancel',{solicitadoPor:'CLIENTE',motivo:'Cancelada por el cliente desde Booking'},{'Idempotency-Key':randomUUID()});
    check(clientCancellation.status===200&&clientCancellation.body.refundStatus==='REFUNDED'&&clientCancellation.body.porcentajeReembolso===100,'Cancelacion del cliente dentro de plazo reembolsa100%');
    const todayLocal=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const lateInput={...input,fechaInicio:todayLocal,fechaFin:new Date(Date.parse(todayLocal)+86400000).toISOString().slice(0,10)},lateQuote=await api('/alojamientos/availability',lateInput);
    const lateOrder=await api('/alojamientos/orders/create',{...order,...lateInput,cotizacionId:lateQuote.body.cotizacionId,totalPagar:lateQuote.body.precioTotalCotizado,payment_reference:undefined},{'Idempotency-Key':randomUUID()});
    check(lateOrder.status===201,'Reserva local para probar cancelacion fuera de ventana');
    const lateCancel=await api('/alojamientos/orders/'+lateOrder.body.orderId+'/cancel',{solicitadoPor:'CLIENTE'},{'Idempotency-Key':randomUUID()});
    check(lateCancel.status===200&&lateCancel.body.refundStatus==='NO_REFUND'&&lateCancel.body.montoReembolsado==='0.00'&&lateCancel.body.penalidad===lateOrder.body.total&&lateCancel.body.cuposRestaurados,'Sin reembolso tambien cancela con200 y libera inventario');
    r = await api('/alojamientos/availability', input);
    check(r.body.habitacionesRemanentes === 2, 'Inventario recuperado tras compensación');
    const maintenance = await command('ms_inventory', 'block', {
      hotel,
      start,
      end,
      quantity: 1,
      eventId: randomUUID(),
    });
    check(maintenance.status === 200, 'Bloqueo físico persistido');
    check(
      (await api('/alojamientos/availability', input)).body.habitacionesRemanentes === 1,
      'Bloqueo reduce cupo por noche',
    );
    check(
      (await command('ms_inventory', 'unblock', { ids: maintenance.body.ids })).status === 200,
      'Desbloqueo restaura cupo',
    );
    r = await api('/alojamientos/' + hotel + '/inventario?desde=' + start + '&hasta=' + end);
    schema('InventarioResponseV2', r.body);
    check(r.body.noches.length === 2, 'Snapshot nocturno canónico');
    // Recepción y housekeeping reales, autorización early check-in del servicio admin.
    const next = await api('/alojamientos/availability', input),
      stayOrder = await api(
        '/alojamientos/orders/create',
        {
          ...order,
          cotizacionId: next.body.cotizacionId,
          totalPagar: next.body.precioTotalCotizado,
        },
        { 'Idempotency-Key': randomUUID() },
      );
    check(stayOrder.status === 201, 'Reserva para recepción');
    const ref = stayOrder.body.orderId;
    check(
      (
        await api('/alojamientos/orders/' + ref + '/check-in', {
          titularIdentificacion: 'AB1234567',
        })
      ).body.code === 'CHECKIN_TIME_NOT_REACHED',
      'Check-in temprano rechazado',
    );
    check(
      (await api('/alojamientos/orders/' + ref + '/early-checkin', { autorizado: true }, {}, 'PUT'))
        .status === 200,
      'Administrador autoriza early check-in',
    );
    r = await api('/alojamientos/orders/' + ref + '/check-in', {
      titularIdentificacion: 'AB1234567',
    });
    check(r.status === 200, 'Recepción asigna habitación READY');
    const deniedCancel=await api('/alojamientos/orders/'+ref+'/cancel',{solicitadoPor:'CLIENTE'},{'Idempotency-Key':randomUUID()});
    check(deniedCancel.status===409&&deniedCancel.body.code==='INVALID_STATE_TRANSITION','Reserva CHECKED_IN no se cancela');
    schema('CheckInResponseV2', r.body);
    r=await api('/alojamientos/admin/recepcion/'+ref+'/checkin',{huespedes_reales:2});
    check(r.status===200&&r.body.notificacionBooking==='PENDING','Recepcion presencial crea notificacion durable');
    for(let i=0;i<70;i++){const status=await api('/alojamientos/admin/recepcion/notificaciones?order_id='+ref);if(status.body[0]?.state==='DELIVERED')break;await delay(100);}
    check(checkinAttempts>=2&&checkinDeliveries.length===1,'401 remoto no confirma; la notificacion se reintenta hasta200');
    check(checkinDeliveries[0].body.client_id===guestClientId&&checkinDeliveries[0].body.estado==='CONFIRMADO_ASISTIDO'&&checkinDeliveries[0].body.huespedes_reales===2,'Booking recibe cliente real, estado asistido y numero real de huespedes');
    await api('/alojamientos/admin/recepcion/'+ref+'/checkin',{huespedes_reales:2});await delay(250);
    check(checkinDeliveries.length===1,'Repetir check-in presencial no duplica notificaciones');
    r=await api('/alojamientos/orders/'+ref+'/checkout',{consumosMinibar:[{item:'Agua',precio:'-1.00',cantidad:1}]});
    check(r.status===422||r.status===400,'Consumo invalido se rechaza antes de liberar habitacion');
    check((await api('/alojamientos/orders/'+ref)).body.estado==='CHECKED_IN','Check-out invalido no cambia estado');
    check((await api('/alojamientos/admin/recepcion/'+ref+'/checkout',{})).status===422,'Check-out presencial exige devolucion de llaves');
    r = await api('/alojamientos/admin/recepcion/' + ref + '/checkout', {llavesRecibidas:true,observaciones:'Salida comprobada',consumosMinibar:[{item:'Agua',precio:'1.25',cantidad:2}],metodoPagoConsumos:'EFECTIVO'});
    check(
      r.status === 200 && r.body.claveDigitalRevocada,
      'Checkout revoca clave y crea tarea de limpieza',
    );
    schema('CheckOutResponseV2', r.body);
    const deniedCompleted=await api('/alojamientos/orders/'+ref+'/cancel',{solicitadoPor:'CLIENTE'},{'Idempotency-Key':randomUUID()});
    check(deniedCompleted.status===409&&deniedCompleted.body.code==='INVALID_STATE_TRANSITION','Reserva CHECKED_OUT no se cancela');
    check(r.body.consumosAdicionales==='2.50','Consumos se liquidan con decimales exactos');
    const afterDeparture=await api('/alojamientos/'+hotel+'/inventario?desde='+start+'&hasta='+end);
    check(afterDeparture.body.noches.every(n=>n.reservadas===0&&n.bloqueadas===1),'Salida anticipada libera noches pero unidad sucia sigue bloqueada todas las noches');
    const tasks = await command('ms_housekeeping', 'tasks');
    check(
      tasks.body.tasks.length === 1 && tasks.body.tasks[0].state === 'PENDING',
      'Housekeeping tiene tarea propia durable',
    );
    check(
      (await command('ms_housekeeping', 'complete', { id: tasks.body.tasks[0].id })).body.state ===
        'READY',
      'Desinfección e inspección habilitan habitación',
    );
    check((await api('/alojamientos/'+hotel+'/inventario?desde='+start+'&hasta='+end)).body.noches.every(n=>n.disponibles===2),'Limpieza restaura tambien las noches futuras');
    const operations=await api('/alojamientos/admin/web/operaciones');
    check(operations.status===200&&operations.body.rooms.length===2&&operations.body.orders.some(o=>o.orderId===ref),'Panel operativo consulta habitaciones y reservas sin mezclar estados');
    check((await api('/alojamientos/admin/recepcion/reintentar',{})).body.scheduled===true,'Recepcion puede programar reintentos sin repetir llegadas');
    r = await api('/alojamientos/' + hotel + '/resenas', {
      reservaId: ref,
      calificacionGlobal: 9,
      comentario: 'Estancia de prueba completada correctamente',
    });
    check(r.status === 403, 'Un token de servicio no suplanta al huésped para reseñar');
    const customerToken=require('jsonwebtoken').sign({roles:['CLIENTE'],scope:'alojamientos:read'},config.jwtSecret,{algorithm:'HS256',subject:'booking-key',issuer:'kawsay-microservices',audience:'alojamientos',expiresIn:900});
    r=await api('/alojamientos/'+hotel+'/resenas',{reservaId:ref,calificacionGlobal:9,comentario:'Estancia de prueba completada correctamente'},{'X-API-Key':'',Authorization:'Bearer '+customerToken});
    check(r.status===201,'Titular reseña estancia completada en otro servicio');
    const propertyKey=randomUUID(),property={nombre:'Kawsay Nueva Prueba',destino:'Cuenca',direccion:'Direccion de demostracion',descripcion:'Alojamiento ficticio para prueba de integracion',precioPorNoche:'75.50',habitaciones:2,adultos:2,ninos:0,estrellas:3,desde:start,hasta:end,foto:'https://example.com/hotel.jpg'};
    check((await api('/alojamientos/admin/propiedades',property,{'Idempotency-Key':propertyKey,'X-API-Key':''})).status===401,'Alta de alojamiento exige autorizacion');
    check((await api('/alojamientos/admin/propiedades',{...property,precioPorNoche:'75.555'},{'Idempotency-Key':randomUUID()})).status===400,'Alta rechaza dinero con mas de dos decimales');
    await stop('ms_pricing');
    r=await api('/alojamientos/admin/propiedades',property,{'Idempotency-Key':propertyKey});
    check(r.status===503,'Fallo de tarifa deja alta recuperable');
    check(!(await api('/alojamientos?ciudad=Cuenca')).body.data.some(h=>h.nombre===property.nombre),'Alojamiento incompleto no aparece en catalogo');
    await launch('ms_pricing',stockUrl);
    r=await api('/alojamientos/admin/propiedades',property,{'Idempotency-Key':propertyKey});
    check(r.status===201,'Reintento publica catalogo habitaciones tarifa e inventario');
    const newHotel=r.body.alojamientoId;
    const replayProperty=await api('/alojamientos/admin/propiedades',property,{'Idempotency-Key':propertyKey});
    check(replayProperty.status===200&&replayProperty.body.alojamientoId===newHotel,'Repetir alta no duplica alojamiento ni habitaciones');
    const newCatalog=await api('/alojamientos?ciudad=Cuenca');schema('AlojamientoListResponseV2',newCatalog.body);
    check(newCatalog.body.data.some(h=>h.id===newHotel&&h.precioPorNoche==='75.50'),'Booking ve la tarifa ingresada y filtro por ciudad');
    const newDetail=await api('/alojamientos/'+newHotel);schema('AlojamientoDetalleV2',newDetail.body);
    const newRooms=await api('/alojamientos/'+newHotel+'/habitaciones');
    check(newRooms.status===200&&newRooms.body.habitaciones[0].habitacionesTotales===2,'Dos habitaciones fisicas sin duplicados');
    const newInput={...input,alojamientoId:newHotel},newQuote=await api('/alojamientos/availability',newInput);
    check(newQuote.status===200&&newQuote.body.habitacionesRemanentes===2&&newQuote.body.desglosePrecio.precioNoche==='75.50','Nueva propiedad es cotizable por Booking');
    const newOrder=await api('/alojamientos/orders/create',{...order,...newInput,cotizacionId:newQuote.body.cotizacionId,totalPagar:newQuote.body.precioTotalCotizado},{'Idempotency-Key':randomUUID()});
    check(newOrder.status===201,'Reserva de integracion en alojamiento nuevo');
    check((await api('/alojamientos/'+newHotel+'/inventario?desde='+start+'&hasta='+end)).body.noches.every(n=>n.disponibles===1),'La web muestra el descuento por noche tras reservar');
    const editRooms=count=>api('/alojamientos/admin/web/propiedades/'+newHotel,{habitaciones:count},{},'PATCH');
    check((await editRooms(3)).status===200,'Administrador aumenta habitaciones con reserva vigente');
    check((await api('/alojamientos/'+newHotel+'/inventario?desde='+start+'&hasta='+end)).body.noches.every(n=>n.habitacionesTotales===3&&n.disponibles===2),'Aumento actualiza stock de cada noche');
    check((await editRooms(1)).status===200,'Reduccion retira solo las dos habitaciones libres');
    check((await api('/alojamientos/'+newHotel+'/inventario?desde='+start+'&hasta='+end)).body.noches.every(n=>n.reservadas===1&&n.disponibles===0),'Reduccion conserva asignacion y reserva existente');
    const anotherQuote=await api('/alojamientos/availability',{...newInput,fechaInicio:end,fechaFin:new Date(Date.parse(end)+86400000).toISOString().slice(0,10)});
    check(anotherQuote.body.habitacionesRemanentes===1,'Noches nuevas usan la nueva capacidad');
    check((await editRooms(0)).status===422,'Cantidad cero se rechaza sin retirar habitaciones');
    await editRooms(2);
    const lastQuote=await api('/alojamientos/availability',newInput);
    const lastRoomOrder=await api('/alojamientos/orders/create',{...order,...newInput,payment_reference:undefined,cotizacionId:lastQuote.body.cotizacionId,totalPagar:lastQuote.body.precioTotalCotizado},{'Idempotency-Key':randomUUID()});
    check(lastRoomOrder.status===201,'Se reserva la segunda habitacion para comprobar proteccion');
    const protectedReduction=await editRooms(1);
    check(protectedReduction.status===409&&protectedReduction.body.code==='CONFLICT','No se retira una habitacion comprometida por una reserva');
    await api('/alojamientos/orders/'+lastRoomOrder.body.orderId+'/cancel',{solicitadoPor:'CLIENTE'},{'Idempotency-Key':randomUUID()});
    await api('/alojamientos/orders/'+newOrder.body.orderId+'/cancel',{solicitadoPor:'SAGA_ORCHESTRATOR'},{'Idempotency-Key':randomUUID()});
    check((await api('/alojamientos/'+newHotel+'/inventario?desde='+start+'&hasta='+end)).body.noches.every(n=>n.disponibles===2),'Cancelar restaura el cupo de la nueva propiedad');
    for (let i = 0; i < 150; i++) {
      r = await api('/alojamientos/admin/stock/status');
      if (r.body.pending === 0) break;
      await delay(200);
    }
    check(r.body.pending === 0, 'Outbox confirma REST y RabbitMQ tras fallos simulados');
    check(
      deliveries.length > 0 && restAttempts > deliveries.length,
      'REST real reintenta sin perder cambios',
    );
    check(fs.existsSync(amqpFile), 'RabbitMQ confirmó publicaciones de prueba');
    r = await api('/alojamientos/eventos?limit=200');
    schema('AlojamientosEventosResponseV2', r.body);
    check(
      !JSON.stringify(r.body).includes('AB1234567') &&
        !JSON.stringify(r.body).includes('cliente@example.com'),
      'Feed agregado sin PII',
    );
    await stop('ms_orders');
    await launch('ms_orders', stockUrl);
    r = await api('/alojamientos/orders/create', order, { 'Idempotency-Key': key });
    check(
      r.status === 201 && r.body.orderId === created.orderId,
      'Reiniciar solo ms_orders conserva idempotencia',
    );
    await stop('ms_pricing');
    r = await api('/alojamientos/health');
    check(
      r.status === 503 && r.body.semaforo === 'RED',
      'Fallo de un microservicio se refleja en health',
    );
    console.log(
      `${checks} comprobaciones de ${services.length} servicios y ${services.length+1} procesos. PostgreSQL WASM aislado; REST real y RabbitMQ con doble de confirms.`,
    );
    fs.mkdirSync('artifacts',{recursive:true});
    fs.writeFileSync('artifacts/microservices-test-report.json',JSON.stringify({checkedAt:new Date().toISOString(),checks,services,passed:true,environment:'local-isolated',bookingCentralCheckinVerified:false},null,2));
  } finally {
    for (const name of [...running.keys()].reverse()) await stop(name);
    if (mock) {mock.closeAllConnections?.();await new Promise((r) => mock.close(r));}
    for (const [name, record] of running)
      if (record.logs.includes('fallida') || record.child.exitCode > 0)
        console.error(name, record.logs.slice(-2000));
  }
})().catch((e) => {
  console.error(e);
  for (const [name, record] of running) console.error(name, record.logs.slice(-1200));
  process.exitCode = 1;
});
