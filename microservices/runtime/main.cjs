const express = require('express');
const crypto = require('node:crypto');
const { services, openStore, config, Problem, fail } = require('./shared.cjs');
const service = process.env.SERVICE_NAME || process.argv[2] || 'gateway';
if (![...services, 'gateway'].includes(service)) throw Error('SERVICE_NAME inválido');
(async () => {
  const app = express();
  app.disable('x-powered-by');
  let store,
    dispatch,
    stopWorker = async () => {};
  if (service === 'gateway') {
    app.get('/administracion',(_req,res)=>res.sendFile(require('node:path').join(__dirname,'properties.html')));
    app.get('/recepcion',(_req,res)=>res.sendFile(require('node:path').join(__dirname,'reception.html')));
    app.use('/api/v2', require('./gateway.cjs')());
    app.get('/health', (_req, res) => res.json({ status: 'UP', service }));
  } else {
    store = await openStore(service);
    dispatch = await require('./' + service + '.cjs')(store);
    app.use(express.json({ limit: '128kb' }));
    app.get('/health', async (_req, res) => {
      try {
        await store.q('SELECT 1');
        res.json({ status: 'UP', service });
      } catch {
        res.status(503).json({ status: 'DOWN', service });
      }
    });
    app.post('/command', async (req, res) => {
      try {
        const provided = Buffer.from(req.headers['x-internal-key'] || ''),
          expected = Buffer.from(config.internalKey);
        if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected))
          fail(401, 'UNAUTHORIZED', 'Acceso interno requerido');
        if (req.body.action === 'health') {
          await store.q('SELECT 1');
          return res.json({ status: 'UP', service });
        }
        res.json(await dispatch(req.body.action, req.body.input || {}, req.body.context || {}));
      } catch (e) {
        if (!(e instanceof Problem)) console.error(service, 'operación fallida', e.code || e.name);
        res
          .status(e instanceof Problem ? e.status : 500)
          .json({
            code: e instanceof Problem ? e.code : 'INTERNAL_ERROR',
            detail: e instanceof Problem ? e.message : 'Error interno',
            extra: e.extra || {},
          });
      }
    });
    if (service === 'ms_inventory') stopWorker = require('./worker.cjs')(store);
    if (service === 'ms_reception') stopWorker = require('./checkin-notifications.cjs').worker(store);
    if (service === 'ms_orders') {
      let running = false;
      const timer = setInterval(async () => {
        if (running) return;
        running = true;
        try {
          await dispatch('recover', {}, {});
        } catch {
        } finally {
          running = false;
        }
      }, 1000);
      timer.unref();
      stopWorker = async () => {
        clearInterval(timer);
        while (running) await new Promise((r) => setTimeout(r, 20));
      };
    }
  }
  const port =
    Number(process.env.PORT) || (service === 'gateway' ? 3010 : 4011 + services.indexOf(service));
  const server = app.listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log(service + ' escuchando en ' + port),
  );
  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    server.closeIdleConnections?.();
    await new Promise((r) => server.close(r));
    await stopWorker();
    await store?.db.close();
    process.exit(0);
  }
  process.on('SIGINT', () => void close());
  process.on('SIGTERM', () => void close());
})().catch((e) => {
  console.error(service, 'no pudo iniciar:', e.code || e.name);
  process.exitCode = 1;
});
