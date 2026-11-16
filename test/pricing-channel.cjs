const fs=require('node:fs'),assert=require('node:assert/strict'),http=require('node:http'),{PGlite}=require('@electric-sql/pglite');
(async()=>{
 const db=new PGlite(),server=http.createServer((req,res)=>{let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const b=JSON.parse(raw);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(b.action==='type'?{adult_capacity:2,child_capacity:1}:{remaining:4}));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));process.env.MS_ROOMS_URL=process.env.MS_INVENTORY_URL='http://127.0.0.1:'+server.address().port;
 process.env.BOOKING_TAX_COLLECTION='central';
 try{
  for(const file of ['docs/rda2/sql/common.sql','docs/rda2/sql/ms_pricing.sql','microservices/sql/runtime.sql','microservices/sql/central-tax-collection.sql'])await db.exec(fs.readFileSync(file,'utf8'));
  await db.exec(fs.readFileSync('microservices/sql/central-tax-collection.sql','utf8'));
  const q=async(sql,args)=>(await db.query(sql,args)).rows;
  const dispatch=await require('../microservices/runtime/ms_pricing.cjs')({q,tx:fn=>db.transaction(t=>fn(async(sql,args)=>(await t.query(sql,args)).rows))});
  await q("INSERT INTO rate_plans(hotel_id,type_code,code,name,regime,payment_model,base_occupancy,base_night_price,refundable,cancellation_hours,late_penalty_percent,is_default) VALUES('HTL-TEST-001','SUITE_DELUXE','FLEX_BB','Test','DESAYUNO_INCLUIDO','PREPAGO',2,50,true,48,100,true)");
  const start=new Date(Date.now()+10*86400000).toISOString().slice(0,10),end=new Date(Date.parse(start)+3*86400000).toISOString().slice(0,10);
  const input={alojamientoId:'HTL-TEST-001',tipoHabitacionCodigo:'SUITE_DELUXE',fechaInicio:start,fechaFin:end,cantidadHabitaciones:1,ocupantes:{adultos:1,ninos:0}};
  const booking=await dispatch('quote',input,{priceChannel:'booking'});assert.equal(booking.precioTotalCotizado,'150.00');assert.equal(booking.desglosePrecio.precioNoche,'50.00');assert.equal(booking.desglosePrecio.ivaValor,'0.00');assert.equal(booking.desglosePrecio.tasaMunicipal,'0.00');
  const web=await dispatch('quote',input,{priceChannel:'web'});assert.equal(web.precioTotalCotizado,'178.50');
  await assert.rejects(dispatch('calculate',{...input,cotizacionId:booking.cotizacionId},{priceChannel:'web'}));
  const two=await dispatch('quote',{...input,cantidadHabitaciones:2,ocupantes:{adultos:4,ninos:0}},{priceChannel:'booking'});assert.equal(two.precioTotalCotizado,'300.00');
  const rows=await q('SELECT tax_collection,subtotal::text,total::text FROM quotes ORDER BY created_at');assert.equal(rows[0].tax_collection,'BOOKING');assert.equal(rows[1].tax_collection,'HOTEL');
  process.env.BOOKING_TAX_COLLECTION='hotel';const frozen=await dispatch('calculate',{...input,cotizacionId:booking.cotizacionId},{priceChannel:'booking'});assert.equal(frozen.breakdown.totalPagar,'150.00');
  console.log('OK Booking recibe 50.00/noche, 150.00/3 noches, cantidades correctas, web separada y cotizacion congelada');
 }finally{await db.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
