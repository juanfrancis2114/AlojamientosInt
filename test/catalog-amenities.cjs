const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const db=new PGlite();try{
 for(const file of ['docs/rda2/sql/common.sql','docs/rda2/sql/ms_catalog.sql','microservices/sql/runtime.sql'])await db.exec(fs.readFileSync(file,'utf8'));
 const q=async(sql,params)=>(await db.query(sql,params)).rows;
 const dispatch=await require('../microservices/runtime/ms_catalog.cjs')({q,tx:fn=>db.transaction(t=>fn(async(sql,params)=>(await t.query(sql,params)).rows))});
 await q("INSERT INTO hotels(hotel_id,provider_id,name,destination,address,property_type,stars) VALUES('HTL-TEST-001','test','Hotel Prueba','Quito','Direccion de prueba','HOTEL',3)");
 await dispatch('update',{hotel:'HTL-TEST-001',body:{precioPorNoche:'80.00',amenidades:['Piscina','WiFi','Piscina']}});
 let hotel=await dispatch('detail',{hotel:'HTL-TEST-001'});assert.deepEqual(hotel.amenidades,['Piscina','WiFi']);assert.equal(hotel.precioPorNoche,'80.00');
 await dispatch('update',{hotel:'HTL-TEST-001',body:{amenidades:[]}});hotel=await dispatch('detail',{hotel:'HTL-TEST-001'});assert.deepEqual(hotel.amenidades,[]);assert.equal(hotel.precioPorNoche,'80.00');
 await assert.rejects(dispatch('update',{hotel:'HTL-TEST-001',body:{amenidades:'Piscina'}}));
 await dispatch('update',{hotel:'HTL-TEST-001',body:{coordenadasGps:{latitud:-0.22,longitud:-78.51}}});
 hotel=await dispatch('detail',{hotel:'HTL-TEST-001'});assert.deepEqual(hotel.coordenadasGps,{latitud:-0.22,longitud:-78.51});
 assert.deepEqual((await dispatch('list',{})).data[0].coordenadasGps,hotel.coordenadasGps);
 await assert.rejects(dispatch('update',{hotel:'HTL-TEST-001',body:{coordenadasGps:{latitud:91,longitud:0}}}));
 assert.deepEqual((await dispatch('detail',{hotel:'HTL-TEST-001'})).coordenadasGps,hotel.coordenadasGps);
 console.log('OK servicios persisten, se publican, se desmarcan y no alteran el precio');
 }finally{await db.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
