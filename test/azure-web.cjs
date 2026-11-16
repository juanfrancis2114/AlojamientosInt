const assert=require('node:assert/strict'),express=require('express'),jwt=require('jsonwebtoken');
const {HttpException}=require('@nestjs/common');
const {azureWebRouter}=require('../dist/modules/alojamientos/azure-web');
const servers=[];let received,checks=0;
async function listen(app){const s=app.listen(0,'127.0.0.1');servers.push(s);await new Promise(r=>s.once('listening',r));return 'http://127.0.0.1:'+s.address().port;}
function check(ok,label){assert.ok(ok,label);checks++;console.log('OK '+label);}
(async()=>{
 process.env.AZURE_WEB_ENABLED='true';process.env.WEB_BRIDGE_SECRET='test-bridge-secret-that-is-longer-than-32';process.env.AZURE_GATEWAY_API_KEY='server-only-key';
 const upstream=express();upstream.use(express.json());upstream.use((req,res)=>{
  if(req.path==='/alojamientos/orders/create'){received={body:req.body,headers:req.headers};return res.status(201).json({orderId:'test-order',codigoReserva:'BK-HOTEL-TEST',estado:'CONFIRMED',total:'119.00',currency:'USD',checkinFecha:'2026-12-01',checkoutFecha:'2026-12-02',ocupantes:{adultos:2},cantidadHabitaciones:1,huespedTitular:req.body.huespedTitular});}
  if(req.path==='/alojamientos/orders'){const claims=jwt.verify(req.headers['x-web-user-token'],process.env.WEB_BRIDGE_SECRET,{issuer:'kawsay-web-bridge',audience:'alojamientos'});assert.equal(claims.email,'guest@example.com');return res.json({data:[],metadata:{has_next:false}});}
  res.status(404).json({detail:'Not found'});
 });
 process.env.AZURE_GATEWAY_URL=await listen(upstream);
 const app=express();app.use('/api/v2/web',azureWebRouter({auth:async(req,admin)=>{if(!req.headers['x-test-user'])throw new HttpException('Sesion requerida',401);const role=req.headers['x-test-user'];if(admin&&role!=='admin')throw new HttpException('Solo administradores',403);return {id:123,email:'guest@example.com',name:'Guest Example',role};}}));
 const base=await listen(app);
 async function call(path,body,user){const r=await fetch(base+'/api/v2/web/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{'X-Test-User':user}:{}),'Idempotency-Key':'9df46f9c-ed57-4445-9848-c30f5db06365'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};}
 check((await call('config')).body.mode==='azure','Configuracion publica indica Azure sin secretos');
 check((await call('orders')).status===401,'Reservas de la web exigen sesion');
 check((await call('admin/integracion/reservas',undefined,'customer')).status===403,'Recepcion exige administrador');
 check((await call('orders',undefined,'customer')).status===200,'Sesion web se firma al consultar Azure');
 const input={alojamientoId:'HTL-TEST',fechaInicio:'2026-12-01',fechaFin:'2026-12-02'},quote={cotizacionId:'quote-id',precioTotalCotizado:'119.00'};
 const preview=userId=>jwt.sign({kind:'preview',userId,input,quote},process.env.WEB_BRIDGE_SECRET,{issuer:'kawsay-web',audience:'kawsay-web',expiresIn:1800});
 check((await call('orders/create',{order_preview_id:preview(456)},'customer')).status===403,'Una cuenta no usa la cotizacion de otra');
 check((await call('orders/create',{order_preview_id:preview(123)},'admin')).status===403,'Administrador no puede comprar');
 const result=await call('orders/create',{order_preview_id:preview(123),customer_details:{first_name:'Guest',last_name:'Example',email:'forged@example.com',tipoDocumento:'PASAPORTE',identificacion:'AB1234567',telefono:'+593991234567'}},'customer');
 check(result.status===201&&result.body.locator==='BK-HOTEL-TEST','Reserva canonical se adapta a confirmacion de la web');
 check(received.body.huespedTitular.email==='guest@example.com'&&received.headers['idempotency-key']==='9df46f9c-ed57-4445-9848-c30f5db06365','Reserva conserva correo de sesion e idempotencia');
 check(!JSON.stringify(result.body).includes('server-only-key'),'Respuesta no expone credenciales del puente');
 console.log(checks+' comprobaciones del puente web');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>servers.forEach(s=>s.closeAllConnections?.()||s.close()));
