const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const db=new PGlite(),fetchOriginal=global.fetch;try{
 await db.exec(fs.readFileSync('docs/rda2/sql/common.sql','utf8'));
 await db.exec(fs.readFileSync('microservices/sql/runtime.sql','utf8'));
 const store={q:async(sql,args)=>(await db.query(sql,args)).rows,tx:fn=>db.transaction(t=>fn(async(sql,args)=>(await t.query(sql,args)).rows))};
 const geocode=require('../microservices/runtime/geocoding.cjs');let calls=0,url;
 global.fetch=async target=>{calls++;url=new URL(target);return {ok:true,json:async()=>({lat:'-0.22',lon:'-78.51',display_name:'Dirección extensa del proveedor',address:{road:'Calle García Moreno',house_number:'N5-10',suburb:'Centro Histórico',city:'Quito',state:'Pichincha'}})};};
 const input={latitud:-0.22,longitud:-78.51};let rows=await geocode(store,input);
 assert.equal(rows[0].direccion,'Calle García Moreno N5-10, Centro Histórico, Quito, Pichincha');assert.equal(url.pathname,'/reverse');assert.equal(url.searchParams.get('lat'),'-0.22');assert.equal(url.searchParams.get('addressdetails'),'1');
 assert.deepEqual(await geocode(store,input),rows);assert.equal(calls,1,'cache avoids provider request');
 await assert.rejects(geocode(store,{latitud:91,longitud:0}));await assert.rejects(geocode(store,{latitud:'-0.22',longitud:-78.51}));
 await assert.rejects(geocode(store,{latitud:-0.23,longitud:-78.52}),e=>e.status===429);
 await store.q("DELETE FROM service_records WHERE id='geocode-rate'");
 global.fetch=async target=>{url=new URL(target);return {ok:true,json:async()=>[{lat:'-0.21',lon:'-78.50',display_name:'Resultado búsqueda',address:{road:'Calle Espejo',city:'Quito'}}]};};
 rows=await geocode(store,{query:'Calle Espejo, Quito'});assert.equal(url.pathname,'/search');assert.equal(rows[0].direccion,'Calle Espejo, Quito');
 await store.q("DELETE FROM service_records WHERE id='geocode-rate'");global.fetch=async()=>({ok:true,json:async()=>({error:'Unable to geocode'})});
 assert.deepEqual(await geocode(store,{latitud:0,longitud:0}),[]);
 console.log('OK reverse devuelve calle, numero y localidad; busqueda compatible; cache; limite global; coordenadas invalidas; zona sin direccion');
 }finally{global.fetch=fetchOriginal;await db.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
