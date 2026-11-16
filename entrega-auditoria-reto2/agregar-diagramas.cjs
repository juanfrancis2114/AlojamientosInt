// Standalone documentation edition. Does not change source, data, or cloud resources.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('@playwright/test'),{pathToFileURL}=require('node:url');
const dir=__dirname,stem='CUADERNO-AUDITORIA-RETO-2-POR-SEMANAS-ILUSTRADO';
const definitions={
 1:['Alcance de la auditoría',['Leer requisitos','Inspeccionar código','Contrastar evidencia','Registrar hallazgos','Revisión humana','Conservar el sistema'],'La revisión termina en un informe; no ejecuta cambios sobre reservas o infraestructura.'],
 2:['Precedencia y trazabilidad',['Temario y prácticas','Contrato canónico','Acuerdos posteriores','Código existente','Pruebas y límites','Conclusión verificable'],'El material académico explica conceptos. Contratos y acuerdos determinan qué contrastar en el proyecto.'],
 3:['Ciclo de revisión de IA',['Necesidad humana','Restricciones y contrato','Propuesta de IA','Revisión de cambios','Prueba pertinente','Aceptar o corregir'],'La persona decide después de revisar; la salida de IA no equivale a una aprobación.'],
 4:['Del requisito a la aceptación',['Regla de negocio','Invariante protegido','Caso de prueba','Resultado observado','Comparar con criterio','Aceptación o pendiente'],'Ejemplo: no sobreventa → competir por el último cupo → comprobar una sola reserva confirmada.'],
 5:['Cuatro conexiones del sistema',[], 'Las cajas verdes representan el mismo backend Kawsay. Se separan recorridos para facilitar la copia.'],
 6:['Distribución de responsabilidades',['Gateway','Catálogo + habitaciones','Precios + inventario','Órdenes + clientes','Recepción + limpieza','Esquema de cada servicio'],'Vista por responsabilidades, no cadena literal de llamadas. Las ocho funciones de dominio conservan propietarios distintos.','catalog'],
 7:['Construcción y despliegue',['Código existente','Imagen Docker Linux','Docker Hub privado','Azure descarga imagen','Gateway + 8 servicios','Datos en Supabase'],'Docker Hub distribuye imágenes; Azure las ejecuta. Escalar a cero no implica coste total cero.'],
 8:['Separación de datos',['Catálogo / ms_catalog','Órdenes / ms_orders','Clientes / ms_clients','Inventario / ms_inventory','Recepción / ms_reception','Otros esquemas propios'],'Cada caja representa un propietario y su esquema. No son seis pasos ni accesos SQL cruzados.','catalog'],
 9:['API y documentación',['Operación requerida','Contrato o DTO','Router / controlador','Regla del servicio','Respuesta HTTP','Verificación del contrato'],'Swagger documenta el API, pero no acredita por sí solo persistencia, permisos ni éxito del negocio.'],
 10:['Decisión HTTP',['Solicitud de recurso','Autenticar y validar','Decidir según contrato','Éxito: respuesta 2xx','Recurso ausente: 404','Entrada o conflicto: 4xx'],'La fila inferior muestra resultados alternativos; un error no sucede después de toda respuesta exitosa.','http'],
 11:['gRPC: contraste con el runtime',['Contrato .proto','Cliente gRPC','HTTP/2 + Protobuf','Servidor gRPC','Método o streaming','Respuesta o estado'],'Ejemplo académico. No se acredita este recorrido desplegado en Alojamientos; el RPC interno actual usa HTTP/JSON.'],
 12:['GraphQL: ejemplo de resolver',['Cliente pide campos','Esquema GraphQL','Resolver','Fuente REST o base','Seleccionar campos','Respuesta GraphQL'],'Ejemplo de la práctica. Kawsay utiliza BFF REST; este dibujo no afirma un servidor GraphQL del hotel.'],
 13:['Laboratorio y aplicación real',['Laboratorio SOAP/WSDL','Publicar en broker','Consumidor del evento','Kawsay: API REST','Outbox de stock','REST y RabbitMQ'],'Dos recorridos comparativos. La fila superior es antecedente académico; la inferior describe canales del proyecto.','parallel'],
 14:['Saga con recuperación',['Validar cotización','Asignar inventario','Decisión durable','Confirmar la orden','Fallo: recuperar','Compensar si procede'],'La compensación es una acción comercial condicionada al fallo; no sucede después de toda compra exitosa.','saga'],
 15:['Cuatro versiones diferentes',['Formato: OpenAPI 3.0.3','Negocio: contrato 2.2.0','Ruta pública: /api/v2','Etiqueta de imagen','Código publicado','Consumidor compatible'],'Relaciones de trazabilidad, no equivalencia numérica. Cambiar la etiqueta Docker no cambia automáticamente el contrato.'],
 16:['Validación en capas',['JSON recibido','AJV + reglas de dominio','Decidir con autorización','Válido: continuar','Sin permiso: rechazar','Inválido: error previsto'],'La forma del JSON y la validez comercial se revisan en capas. Una fecha bien escrita puede no existir.','http'],
 17:['Compatibilidad entre versiones',['Esquema anterior','Cambio propuesto','Comparar lectores','Comparar escritores','Compatibilidad o ruptura','Gate antes de publicar'],'Diseño de comprobación propuesto. Un Schema Registry y un gate histórico completos no están acreditados.'],
 18:['Entrada web y agregación',['Navegador React','BFF: identidad web','Gateway: valida rutas','Catálogo o precios','Órdenes o recepción','Respuesta adaptada'],'Las cajas de servicios representan alternativas según operación. El BFF conserva secretos del lado servidor.'],
 19:['Controles del gateway',['Petición entrante','Autenticar consumidor','Limitar solicitudes','Validar y enrutar','Servicio propietario','Respuesta correlacionada'],'Kawsay implementa gateway propio. Kong es una referencia de laboratorio, no el producto acreditado en este nodo.'],
 20:['Fronteras del tráfico',['Booking o web','Gateway: norte-sur','Órdenes: este-oeste','Inventario: este-oeste','HTTPS + clave interna','Mesh / mTLS pendiente'],'La comunicación real usa HTTPS y credencial interna. Mesh y mTLS son pendientes, no pasos activos del recorrido.'],
 21:['Elegibilidad de un alojamiento',['Ficha publicada','Ciudad de búsqueda','Fechas de estancia','Habitaciones solicitadas','Aforo y stock nocturno','Resultado elegible'],'Todos los filtros deben cumplirse. Publicado no significa disponible para cualquier fecha y número de habitaciones.'],
 22:['Precio según canal',['Tarifa × noches × hab.','Identificar canal seguro','Validar y aplicar política','Booking: importe base','Web: política propia','Cotización ajena: rechazo'],'Las dos políticas son alternativas por canal y la cotización conserva el importe. No se elige canal mediante un campo libre.','channels'],
 23:['Idempotencia de compra',['Clave + cuerpo','Buscar decisión durable','Comparar la petición','Idéntica: replay','Otro cuerpo: rechazo','Clave nueva: tramitar'],'Los tres resultados son ramas alternativas. Una nueva operación guarda después su resultado durable.','idempotency'],
 24:['Cancelación por estado',['Referencia recibida','Resolver la orden','Consultar su estado','CONFIRMED: cancelar','CANCELLED: mismo resultado','CHECKED_IN/OUT: 409'],'Solo la primera cancelación válida libera los usos consumidos. Las otras ramas repiten el resultado o rechazan.','cancel'],
 25:['Identidad sin duplicación',['Email + identificación','Normalizar y validar','Buscar ficha coincidente','Existe: mismo client_id','No existe: crear una','Datos contradictorios: 409'],'Las tres salidas son alternativas; no se fusionan fichas de personas distintas para evitar un error.','identity'],
 26:['Controles de llegada presencial',['Rol de recepción','Documento del titular','Estado CONFIRMED','Unidad libre y READY','Registrar llegada','Aviso durable a Booking'],'El modo de pruebas omite fecha y hora para roles autorizados; conserva los controles dibujados.'],
 27:['Entrega de notificación',['Llegada guardada','Aviso PENDING','Enviar a Booking','200: DELIVERED','401/503: pendiente','Reintentar aviso existente'],'200 y error son caminos alternativos. El check-out remoto no se dibuja como activo porque falta especificación externa.','notification'],
 28:['Estado físico de la habitación',['READY: preparada','Check-in autorizado','OCCUPIED: ocupada','Check-out validado','DIRTY: tarea de limpieza','Preparar e inspeccionar'],'Al completar preparación vuelve a READY. La tarea actual registra sus hitos en una operación, no tres firmas independientes.'],
 29:['Stock con outbox y ACK',['Cambio por cada noche','Outbox persistido','Trabajador de entrega','REST: confirmar ACK','RabbitMQ: confirm','Error: conservar pendiente'],'REST y RabbitMQ son canales paralelos; el ACK del broker no demuestra que el usuario final vea el stock.','outbox'],
 30:['Corte de migración seguro',['Origen y respaldo','Copiar IDs y auxiliares','Comparar datos','Cambiar conexiones','Nuevas reservas destino','No volver a copia vieja'],'Una reversión de URL no migra los datos nuevos. La auditoría documental no repite estas operaciones.'],
 31:['Presentación sin inventar datos',['Orden recibida de Booking','Adaptador BFF','Cantidades reales','Detalle de reserva','Factura demostrativa','Cliente ve lo registrado'],'Habitaciones, huéspedes y noches se leen de la orden; no se completan para forzar un total esperado.'],
 32:['Niveles de pruebas',['Unitarias: reglas','Integración: piezas reales','E2E: flujo completo','Casos y entorno','Resultado con límites','Informe de evidencia'],'Los tres primeros son niveles complementarios. Cantidad de pruebas no equivale a cobertura de código.','pyramid'],
 33:['Revisión de calidad de pruebas',['Regla a verificar','Caso positivo y negativo','Doble si es necesario','Ejecutar en aislamiento','¿Detecta el defecto?','Ajustar criterio o suite'],'Mutación y cronología TDD completas no están acreditadas. El dibujo es una guía de revisión, no una medición nueva.'],
 34:['Contrato consumidor-proveedor',['Consumidor necesita','Interacción esperada','Pacto versionado','Proveedor verifica','Resultado por versión','Gate de compatibilidad'],'Flujo Pact propuesto. AJV del esquema actual no equivale a Pact Broker ni a can-i-deploy.'],
 35:['Pipeline y pendientes',['Instalar + compilar','Tipos + lint','Pruebas unitarias','PostgreSQL + API','Contratos históricos: P','Publicar con autorización'],'Los pasos existentes y los pendientes deben distinguirse. La comparación histórica de contratos no se acredita como gate activo.'],
 36:['Tres señales de observabilidad',['Logs: qué ocurrió','Métricas: cuánto','Trazas: recorrido','Correlación existente','Health existente','OTel / backend: pendiente'],'Logs, métricas y trazas son conceptos distintos. El proyecto acredita señales básicas, no la plataforma completa.','catalog'],
 37:['Del dato al objetivo de servicio',['Medir solicitudes','Calcular SLI','Comparar con SLO','Evaluar error budget','Alertar por consumo','Investigar y mitigar'],'Esquema de observabilidad propuesto. Las mediciones históricas no acreditan alertas burn-rate ni un SLO sostenido.'],
 38:['Autenticación y autorización',['Credencial presentada','Validar firma y vigencia','Identificar usuario o nodo','Revisar rol y scope','Comprobar propiedad','Autorizar o denegar'],'Tener un token válido no permite leer cualquier reserva. Roles, scopes y propiedad son controles complementarios.'],
 39:['Controles criptográficos distintos',['HTTPS / AMQPS','JWT / HMAC: firmas','Hash con sal: contraseña','AES-GCM: clave digital','Secretos fuera del cliente','WAF / mTLS: pendiente'],'Cada caja representa un control o pendiente diferente, no una cadena de cifrado aplicada a cada dato.','catalog'],
 40:['Dictamen humano de cierre',['Criterio solicitado','Evidencia localizada','Comparar y explicar','Implementado con límites','Pendiente explícito','Decisión humana firmada'],'No se marcan capacidades inexistentes como terminadas. La firma requiere comprensión y revisión personal.'],
};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function diagram(spec,key){
 const [title,nodes,caption,kind='flow']=spec;
 if(key==='5')return {svg:fs.readFileSync(path.join(dir,'arquitectura-contexto.svg'),'utf8'),caption};
 if(key==='6'){
  const services=['Catálogo','Habitaciones','Precios','Inventario','Órdenes','Clientes','Recepción','Limpieza'];
  return {svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 170" role="img" aria-label="Gateway y ocho servicios"><defs><marker id="component-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#245c46"/></marker></defs><style>text{font:11px Arial,sans-serif;fill:#183f36}</style><text x="12" y="15" style="font-weight:bold">Un gateway y ocho propietarios de dominio</text><rect x="250" y="25" width="190" height="30" rx="6" fill="#dceddf" stroke="#718f80"/><text x="345" y="45" text-anchor="middle">Gateway /api/v2</text><path d="M345 55V72H47M345 72H635" fill="none" stroke="#245c46" stroke-width="1.5"/>${services.map((s,i)=>{const x=8+i*84;return `<path d="M${x+39} 72V86" stroke="#245c46" marker-end="url(#component-arrow)"/><rect x="${x}" y="89" width="78" height="33" rx="4" fill="#eef4f0" stroke="#718f80"/><text x="${x+39}" y="109" text-anchor="middle" style="font-size:10px">${s}</text>`;}).join('')}<text x="345" y="145" text-anchor="middle">Cada servicio conserva su esquema de datos y sus reglas.</text><text x="12" y="165" style="font-size:9px">Flechas: distribución de solicitudes. Se omiten llamadas entre dominios para mantener legibilidad.</text></svg>`,caption};
 }
 if(key==='32')return {svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 170" role="img" aria-label="Pirámide de pruebas"><style>text{font:12px Arial,sans-serif;fill:#183f36}</style><text x="12" y="16" style="font-weight:bold">Pirámide de pruebas: alcance y coste</text><path d="M190 29L230 72H150Z" fill="#d2e2f3" stroke="#6385a5"/><path d="M150 72H230L270 114H110Z" fill="#deeadb" stroke="#7c9673"/><path d="M110 114H270L310 156H70Z" fill="#bfd7c6" stroke="#63856e"/><text x="355" y="53">E2E: flujo completo, pocas y costosas</text><text x="355" y="96">Integración: piezas reales colaboran</text><text x="355" y="139">Unitarias: reglas aisladas, muchas y rápidas</text><path d="M235 50H340M275 92H340M315 135H340" stroke="#63856e"/><text x="12" y="168" style="font-size:9px">Esquema conceptual; no presenta porcentajes de cobertura ni nuevos resultados.</text></svg>`,caption};
 const boxes=nodes.map((text,i)=>{
  const x=12+(i%3)*228,y=i<3?30:108;
  const words=text.split(' '),lines=[''];for(const word of words){let last=lines.length-1;if((lines[last]+' '+word).trim().length>25)lines.push(word);else lines[last]=(lines[last]+' '+word).trim();}
  return `<rect x="${x}" y="${y}" width="200" height="43" rx="6" fill="${i<3?'#eef4f0':'#e8f0f8'}" stroke="#718f80"/><text x="${x+100}" y="${y+(lines.length>1?17:26)}" text-anchor="middle">${lines.map((line,j)=>`<tspan x="${x+100}" dy="${j?14:0}">${esc(line)}</tspan>`).join('')}</text>`;
 }).join('');
 const point=i=>({x:12+(i%3)*228,y:i<3?30:108});
 let edges;
 if(kind==='catalog')edges=[];
 else if(kind==='parallel')edges=[[0,1],[1,2],[3,4],[4,5]];
 else if(['http','channels','idempotency','cancel','identity','notification','outbox','saga'].includes(kind)){
  // Upper row is the request; lower row shows branches, not a false sequential path.
  edges=[[0,1],[1,2],[2,5],[5,4],[4,3]];
 }else edges=[[0,1],[1,2],[2,5],[5,4],[4,3]];
 // The visual order is 1,2,3 then 4,5,6. Flow arrows follow that order.
 // To keep text/arrow order consistent, render the lower row reversed for sequential flows.
 const isBranch=['http','channels','idempotency','cancel','identity','notification','outbox','saga'].includes(kind);
 let paths='';
 if(kind!=='catalog'){
  const pairs=isBranch?[[0,1],[1,2],[2,3],[2,4],[2,5]]:(kind==='parallel'?edges:[[0,1],[1,2],[2,3],[3,4],[4,5]]);
  paths=pairs.map(([a,b])=>{const A=point(a),B=point(b);let d;
   if(A.y===B.y)d=`M${A.x+200} ${A.y+21}H${B.x-4}`;
   else if(isBranch){const target=B.x+100;d=`M${A.x+100} ${A.y+43}V89H${target}V${B.y-4}`;}
   else d=`M${A.x+200} ${A.y+22}H${A.x+211}V88H${B.x+100}V${B.y-4}`;
   return `<path d="${d}" fill="none" stroke="#245c46" stroke-width="1.7" marker-end="url(#a${key})"/>`;
  }).join('');
 }
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 170" role="img" aria-label="${esc(title)}"><defs><marker id="a${key}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#245c46"/></marker></defs><style>text{font:12px Arial,sans-serif;fill:#183f36}</style><text x="12" y="16" style="font-weight:bold">${esc(title)}</text>${paths}${boxes}<text x="12" y="166" style="font-size:9px">${kind==='catalog'?'Cajas independientes: responsabilidades o controles; no indican orden de ejecución.':isBranch?'Fila superior: entrada y análisis. Fila inferior: resultados o caminos alternativos.':kind==='parallel'?'Cada fila es un recorrido distinto.':'Leer la fila superior de izquierda a derecha y continuar por la fila inferior.'}</text></svg>`;
 return {svg,caption};
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1000,height:1250},deviceScaleFactor:1});
  await page.goto(pathToFileURL(path.join(dir,'CUADERNO-AUDITORIA-RETO-2-POR-SEMANAS.html')).href);
  const map=JSON.parse(fs.readFileSync(path.join(dir,'MAPA-REORGANIZACION.json')));
  const figures=map.folios.map(f=>({...f,...diagram(definitions[f.originalFolio],String(f.originalFolio))}));
  for(const f of figures){
   await page.locator('#folio-'+f.newFolio).evaluate((el,figure)=>{
    // Replace the earlier ASCII sketch or figure; retain all explanatory paragraphs.
    el.querySelectorAll('pre,figure').forEach(n=>n.remove());
    const fig=document.createElement('figure');fig.className='audit-diagram';fig.innerHTML=figure.svg;
    const cap=document.createElement('figcaption');cap.textContent=figure.caption;fig.append(cap);
    el.querySelector('.review-card').before(fig);
   },f);
  }
  const extras=await page.locator('.page:not(.folio)').count();
  for(let i=0;i<extras;i++){
   const el=page.locator('.page:not(.folio)').nth(i);
   const title=(await el.locator('h1').first().textContent())||'Guía de lectura';
   const spec=[title,['Tema o requisito','Lectura y contraste','Evidencia disponible','Criterio personal','Límite o pendiente','Conclusión registrada'],'Esquema de lectura del bloque; no representa funciones nuevas del sistema.'];
   const fig=diagram(spec,'extra'+i);
   await el.evaluate((node,f)=>{const figure=document.createElement('figure');figure.className='audit-diagram extra-diagram';figure.innerHTML=f.svg;const heading=node.querySelector('h1');heading.after(figure);},fig);
  }
  await page.addStyleTag({content:`body{font-size:10pt;line-height:1.39}.page{padding:12mm 17mm}p{margin-bottom:2.5mm}.audit-diagram{margin:3mm 0;break-inside:avoid}.audit-diagram svg{display:block;width:100%;height:auto}.audit-diagram figcaption{font:8.3pt/1.3 Arial,sans-serif;margin-top:1.4mm;color:#345b4a}.review-card{font-size:8.6pt;line-height:1.3}.review-card p{margin-bottom:1.2mm}.extra-diagram{max-height:45mm}.chapter .extra-diagram{margin-bottom:8mm}.footer{margin-top:3mm}h2{margin-bottom:4mm}`});
  await page.emulateMedia({media:'print'});
  let layout=await page.locator('.folio').evaluateAll(nodes=>nodes.map(el=>({id:el.id,height:Math.round(el.getBoundingClientRect().height),overflow:el.scrollWidth>el.clientWidth,diagrams:el.querySelectorAll('.audit-diagram').length})));
  // Adjust only the few dense folios; do not remove content or diagrams.
  for(const item of layout.filter(f=>f.height>1124))await page.addStyleTag({content:`#${item.id}{font-size:9.6pt;line-height:1.32}#${item.id} p{margin-bottom:2mm}#${item.id} .audit-diagram{margin:2mm 0}#${item.id} .review-card{font-size:8.3pt}#${item.id} h2{font-size:15pt}`});
  layout=await page.locator('.folio').evaluateAll(nodes=>nodes.map(el=>({id:el.id,height:Math.round(el.getBoundingClientRect().height),overflow:el.scrollWidth>el.clientWidth,diagrams:el.querySelectorAll('.audit-diagram').length})));
  if(layout.length!==40||layout.some(f=>f.overflow||f.height>1124||f.diagrams!==1))throw Error('Revisar folios '+JSON.stringify(layout.filter(f=>f.overflow||f.height>1124||f.diagrams!==1)));
  const diagramDir=path.join(dir,'diagramas-por-folio');fs.mkdirSync(diagramDir,{recursive:true});
  for(const f of figures)fs.writeFileSync(path.join(diagramDir,'folio-'+String(f.newFolio).padStart(2,'0')+'.svg'),f.svg);
  for(const n of [1,5,6,14,22,23,27,31,36,40])await page.locator('#folio-'+n).screenshot({path:path.join(dir,'ilustrado-revision-'+n+'.png')});
  await page.title();await page.evaluate(()=>{document.title='Cuaderno Reto 2 ilustrado · 40 folios con diagramas · Juan Hoyos';});
  fs.writeFileSync(path.join(dir,stem+'.html'),'<!doctype html>\n'+await page.locator('html').evaluate(el=>el.outerHTML));
  await page.pdf({path:path.join(dir,stem+'.pdf'),format:'A4',preferCSSPageSize:true,printBackground:true,tagged:true,outline:true});
  const changed=map.sourceSnapshot.filter(s=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'..',s.file))).digest('hex')!==s.sha256);
  if(changed.length)throw Error('Archivos del sistema cambiaron durante la documentación');
  fs.writeFileSync(path.join(dir,'CONTROL-ILUSTRADO.json'),JSON.stringify({folios:40,totalDiagrams:40+extras,layout,sourceHashesUnchanged:true,originalDocumentsPreserved:true,notes:['Se sustituyeron diagramas ASCII por esquemas vectoriales','Cada folio tiene un diagrama específico','Diagramas académicos o propuestos rotulados en sus pies','No se ejecutaron pruebas de negocio ni operaciones productivas']},null,2));
  console.log(JSON.stringify({folios:40,diagrams:40+extras,allFoliosHaveDiagram:true,maxHeight:Math.max(...layout.map(f=>f.height)),pdfBytes:fs.statSync(path.join(dir,stem+'.pdf')).size,sourceHashesUnchanged:true}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
