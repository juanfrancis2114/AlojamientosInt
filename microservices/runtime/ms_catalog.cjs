const { uuid, fail, paginate, rpc, get, put } = require('./shared.cjs');
module.exports = async ({ q, tx }) => {
  if (process.env.SEED_DEMO === 'true' && !(await q('SELECT id FROM hotels LIMIT 1')).length)
    await q(
      "INSERT INTO hotels(hotel_id,provider_id,name,destination,address,property_type,stars,description) VALUES('HTL-KAWSAY-001','kawsay-local','Kawsay Quito Demo','Quito','Dirección de pruebas','HOTEL',4,'Hotel ficticio para integración local')",
    );
  function card(h,meta,photos) {
    return {
      id: h.hotel_id,
      nombre: h.name,
      destino: h.destination,
      direccion: h.address,
      tipoPropiedad: h.property_type,
      estrellas: h.stars,
      precioPorNoche: meta?.precioPorNoche||'120.00',
      moneda: 'USD',
      permitePaquete: true,
      descuentoMaximo: 15,
      checkInPermitidoDesde: '14:00',
      checkOutHoraMaxima: '11:00',
      actualizadoEn: new Date(h.updated_at).toISOString(),
      amenidades: meta?.amenidades||[],
      fotos: photos||[],
      ...(meta?.coordenadasGps?{coordenadasGps:meta.coordenadasGps}:{}),
    };
  }
  return async (action, b,c={}) => {
    if(action==='geocode')return require('./geocoding.cjs')({q,tx},b);
    if(action==='provision')return require('./hotel-provisioning.cjs')({q,tx},b.body,b.key,c);
    if(action==='myReviews'){const rows=await q('SELECT * FROM stay_reviews WHERE customer_subject=$1 OR $2 ORDER BY created_at DESC',[c.actor?.sub||'',c.actor?.roles?.includes('ADMIN')||false]);return Promise.all(rows.map(async r=>({id:r.id,reserva_id:r.order_id,alojamiento:r.hotel_id,puntuacion:Number(r.score),autor:r.public_author,comentario:r.comment,fecha_creacion:r.created_at,respuesta:(await get(q,'review-reply:'+r.id))?.text})));}
    if(action==='reply'){if(typeof b.text!=='string'||b.text.trim().length<3||b.text.length>1500)fail(400,'VALIDATION_FAILED','Respuesta invalida');if(!(await q('SELECT id FROM stay_reviews WHERE id=$1',[b.id])).length)fail(404,'NOT_FOUND','Resena inexistente');await tx(t=>put(t,'review-reply:'+b.id,'review_reply',{text:b.text.trim()}));return {updated:true};}
    if(action==='gallery')return tx(async t=>{
      if(!(await t('SELECT id FROM hotels WHERE hotel_id=$1',[b.hotel])).length)fail(404,'NOT_FOUND','Alojamiento inexistente');
      if(!Array.isArray(b.images)||b.images.length<1||b.images.length>12)fail(400,'VALIDATION_FAILED','Incluye entre una y doce imagenes');
      const images=b.images.map(p=>{try{const u=new URL(p.url);if(u.protocol!=='https:'||u.username||u.password||p.url.length>2000)throw Error();}catch{fail(400,'VALIDATION_FAILED','Imagen HTTPS invalida');}return {url:p.url,descripcion:String(p.descripcion||'').slice(0,180)};});
      if(new Set(images.map(p=>p.url)).size!==images.length)fail(400,'VALIDATION_FAILED','Las imagenes deben ser diferentes');
      await t('DELETE FROM hotel_media WHERE hotel_id=$1',[b.hotel]);for(const [i,p]of images.entries())await t('INSERT INTO hotel_media(hotel_id,url,position) VALUES($1,$2,$3)',[b.hotel,p.url,i]);return images;
    });
    if(action==='update')return tx(async t=>{
      const h=(await t('SELECT * FROM hotels WHERE hotel_id=$1 FOR UPDATE',[b.hotel]))[0];if(!h)fail(404,'NOT_FOUND','Alojamiento inexistente');
      const v=b.body,field=(key,old,min,max)=>{if(v[key]===undefined)return old;const s=String(v[key]).trim();if(s.length<min||s.length>max||/[\u0000-\u001f]/.test(s))fail(400,'VALIDATION_FAILED','Campo invalido: '+key);return s;};
      if(v.coordenadasGps!==undefined){const point=require('./coordinates.cjs')(v.coordenadasGps),meta=await get(t,'hotel-meta:'+b.hotel)||{};await put(t,'hotel-meta:'+b.hotel,'hotel_meta',{...meta,hotel:b.hotel,coordenadasGps:point});}
      if(v.image!==undefined){try{const u=new URL(v.image);if(u.protocol!=='https:'||u.username||u.password||v.image.length>2000)throw Error();}catch{fail(400,'VALIDATION_FAILED','Imagen HTTPS invalida');}await t('INSERT INTO hotel_media(hotel_id,url,position) VALUES($1,$2,0) ON CONFLICT(hotel_id,position) DO UPDATE SET url=excluded.url',[b.hotel,v.image]);}
      // Unpublishing needs a coordinated inventory workflow; never leave Booking selling a hidden property.
      if(v.published!==undefined&&v.published!==h.active)fail(409,'CONFLICT','La publicacion se gestiona junto con el inventario; esta operacion aun no esta habilitada');
      await t('UPDATE hotels SET name=$2,destination=$3,address=$4,description=$5,updated_at=now(),version=version+1 WHERE hotel_id=$1',[b.hotel,field('nombre',h.name,3,150),field('cityId',h.destination,2,80),field('direccion',h.address,5,200),field('descripcion',h.description,0,2000)]);
      if(v.precioPorNoche!==undefined){const meta=await get(t,'hotel-meta:'+b.hotel)||{};await put(t,'hotel-meta:'+b.hotel,'hotel_meta',{...meta,hotel:b.hotel,precioPorNoche:String(v.precioPorNoche)});}
      if(v.amenidades!==undefined){const amenities=require('./amenities.cjs')(v.amenidades),meta=await get(t,'hotel-meta:'+b.hotel)||{};await put(t,'hotel-meta:'+b.hotel,'hotel_meta',{...meta,hotel:b.hotel,amenidades:amenities});}
      return {id:b.hotel,updated:true};
    });
    const metadata=new Map((await q("SELECT payload FROM service_records WHERE kind='hotel_meta'")).map(r=>[r.payload.hotel,r.payload]));
    const media=await q('SELECT hotel_id,url FROM hotel_media ORDER BY position');
    const source=await q('SELECT * FROM hotels WHERE ($1 OR active=true) ORDER BY hotel_id',[action==='adminList'||action==='adminGet']);
    const hotels = source.map(h=>card(h,metadata.get(h.hotel_id),media.filter(p=>p.hotel_id===h.hotel_id).map(p=>p.url)));
    if(action==='adminList'||action==='adminGet'){
      const rows=await Promise.all(source.filter(h=>action==='adminList'||h.hotel_id===b.hotel).map(async h=>{const rooms=await rpc('ms_rooms','list',{hotel:h.hotel_id},c);const r=rooms.habitaciones?.[0]||{};return {...card(h,metadata.get(h.hotel_id),media.filter(p=>p.hotel_id===h.hotel_id).map(p=>p.url)),descripcion:h.description,active:h.active,habitaciones:r.habitacionesTotales||0,capacidadAdultos:r.capacidadAdultos||2,capacidadNinos:r.capacidadNinos||0};}));
      if(action==='adminList')return rows;if(!rows[0])fail(404,'NOT_FOUND','Alojamiento inexistente');return rows[0];
    }
    if (action === 'list') {
      let data = hotels;
      if (b.destino||b.ciudad)
        data = data.filter((h) => h.destino.toLowerCase().includes(String(b.destino||b.ciudad).toLowerCase()));
      if (b.actualizadoDesde) data = data.filter((h) => h.actualizadoEn >= b.actualizadoDesde);
      return paginate(data, b);
    }
    if (action === 'detail') {
      const h = hotels.find((h) => h.id === b.hotel);
      if (!h) fail(404, 'NOT_FOUND', 'Alojamiento inexistente');
      return {
        ...h,
        zonaHoraria: 'America/Guayaquil',
        descripcion: source.find(row=>row.hotel_id===h.id).description||'',
        galeriaFotos: h.fotos,
        proveedor: { id: 'kawsay-local', nombre: 'Kawsay Estancias' },
      };
    }
    if (action === 'categories')
      return [{ id: 'cat-hotel', nombre: 'Hotel', slug: 'hotel', orden: 1 }];
    if (action === 'reviews') {
      const data = await q('SELECT * FROM stay_reviews WHERE hotel_id=$1', [b.hotel]);
      return {
        alojamientoId: b.hotel,
        scorePromedio: data.length
          ? data.reduce((s, r) => s + Number(r.score), 0) / data.length
          : 0,
        totalResenas: data.length,
        metadata: paginate(data, b).metadata,
        resenas: paginate(data, b).data.map((r) => ({
          id: r.id,
          autorNombre: r.public_author,
          calificacionGlobal: Number(r.score),
          fecha: new Date(r.created_at).toISOString().slice(0, 10),
          comentario: r.comment,
          estadiaVerificada: true,
        })),
      };
    }
    if (action === 'review')
      return tx(async (t) => {
        if ((await t('SELECT id FROM stay_reviews WHERE order_id=$1', [b.orderId])).length)
          fail(409, 'CONFLICT', 'La reserva ya tiene reseña');
        const id = uuid();
        await t(
          'INSERT INTO stay_reviews(id,hotel_id,order_id,customer_subject,public_author,score,comment,verified_at) VALUES($1,$2,$3,$4,$5,$6,$7,now())',
          [
            id,
            b.hotel,
            b.orderId,
            b.subject,
            'Huésped verificado',
            b.calificacionGlobal,
            b.comentario,
          ],
        );
        return {
          id,
          autorNombre: 'Huésped verificado',
          calificacionGlobal: b.calificacionGlobal,
          fecha: new Date().toISOString().slice(0, 10),
          comentario: b.comentario,
          estadiaVerificada: true,
        };
      });
    fail(404, 'NOT_FOUND', 'Operación de catálogo desconocida');
  };
};
