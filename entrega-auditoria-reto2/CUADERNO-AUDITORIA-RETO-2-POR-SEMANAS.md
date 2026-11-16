# Cuaderno de auditoría humana — Reto 2 por semanas

**Proyecto:** Kawsay Estancias · Alojamientos.  
**Estudiante:** Juan Hoyos.  
**Corte documental:** 15 de noviembre de 2026.  
**Versión:** reorganizada; conserva los 40 folios y todos los anexos anteriores.

## Cómo transcribir esta versión

Los folios 01–05 introducen el proyecto y el método. Después se agrupa el contenido por semanas 7, 8, 9, 10 y 11. Cada folio conserva su explicación y sus diagramas; termina con una ficha uniforme de concepto, aplicación, criterio humano, evidencia, fallo o pendiente y conclusión. Las prácticas de las semanas 1–6 aparecen como antecedentes relacionados, sin cambiar su semana de origen.

Se mantienen 40 unidades de escritura, no una equivalencia garantizada de 40 hojas manuscritas. La introducción, el índice, los separadores semanales y anexos pueden aumentar el número de páginas del PDF. La letra y el tamaño del cuaderno determinan la extensión a mano.

**Lectura de evidencias:** C = código inspeccionado; H = resultado histórico; L = laboratorio aportado; P = propuesta o pendiente. Los criterios humanos son guías para comprender, aceptar o corregir; no declaraciones de revisiones personales ya realizadas. No se ejecutaron pruebas productivas ni se modificaron aplicaciones, reservas o infraestructura para reorganizar este documento.

La revisión del informe de Posada EC aportó una referencia de organización. No se copiaron sus cifras, herramientas ni resultados al proyecto Kawsay. No se calcula Kappa ni cobertura sin observaciones reales que permitan hacerlo.

# Marco inicial — Proyecto y auditoría humana

Antes de desarrollar las semanas se define qué sistema se audita, qué fuentes se aceptan, cuáles son los límites y cómo se ejerce el criterio humano. Estos folios se escriben una sola vez como introducción del cuaderno.

## Folio 01 — Propósito, alcance y compromiso no destructivo

**Bloque:** Marco inicial — Proyecto y auditoría humana.

La auditoría busca explicar por qué el software generado con ayuda de inteligencia artificial satisface determinados criterios y dónde todavía faltan pruebas o capacidades. El objeto revisado es el nodo de Alojamientos de Kawsay, su interfaz administrativa, el puente web, los microservicios y los contratos de integración con Booking. No se audita todo Booking Central, porque pertenece a otro equipo y no puede inferirse su comportamiento interno a partir de nuestra interfaz.

El sistema se considera operativo por indicación del usuario. Por ello, esta revisión no crea reservas, no realiza llegadas, no cancela órdenes, no limpia habitaciones, no migra bases y no cambia infraestructura. Se leen archivos y se generan únicamente documentos de entrega. Una auditoría responsable preserva el negocio antes de perseguir una demostración académica. Incluso una prueba que después se compensa puede emitir mensajes reales y dejar huellas en plataformas externas.

Mi criterio humano propuesto es exigir trazabilidad entre necesidad, decisión, implementación y evidencia. No basta con afirmar que «la IA dijo que funciona». Debo identificar la regla aplicable, localizar el código que la aplica y explicar una prueba que podría refutarla. Cuando no existe evidencia suficiente, registro un pendiente en lugar de inventar un resultado.

**Entrada para IA reconstruida:** «Revisa de forma no destructiva Alojamientos, preserva los datos y compara cada criterio con evidencia». No es una cita literal de todo el historial.

**Registro personal:** anotar fecha, responsable y límites aceptados. Adjuntar el manifiesto de archivos de esta entrega. **Evidencia:** C, materiales locales; H, conversación previa. **Aceptación:** ninguna función existente debe modificarse para elaborar el cuaderno.

### Ficha de auditoría humana

**Concepto:** Auditar significa contrastar criterios con evidencias.

**Aplicación en Kawsay:** El alcance es el nodo Kawsay y sus adaptadores.

**Criterio humano:** Preservar negocio y datos antes de probar.

**Evidencia y alcance:** Lectura de fuentes; no ensayo productivo nuevo.

**Fallo, mitigación o pendiente:** Evitar mutaciones para obtener una captura.

**Conclusión:** Aprobar solo afirmaciones que se puedan explicar.


---

## Folio 02 — Fuentes, precedencia y diferencia entre aprender e implementar

**Bloque:** Marco inicial — Proyecto y auditoría humana.

Se revisaron el documento de temas del Reto 2 y ocho prácticas HTML. La práctica semana 1 presenta NestJS, Swagger y API base; la semana 2 desarrolla CRUD y códigos HTTP; la semana 3 aborda gRPC; la semana 4 GraphQL; la semana 5 SOAP, RabbitMQ y MVC; la semana 6 Saga; la semana 7 JSON Schema y AJV; y la semana 8 Kong y agregación. Sus nombres de archivo no están ordenados por semana, por eso se identifican mediante su título interno.

El documento de temas incluye las semanas 7 a 11. Describe contratos, gateways, pruebas, observabilidad y seguridad, con varias tecnologías alternativas. Haber estudiado Kong no significa tener Kong desplegado. Tener una práctica gRPC no prueba que el nodo publique un servidor gRPC. El cuaderno relaciona lo aprendido con lo aplicado, y registra explícitamente las diferencias.

La fuente de verdad REST de la integración es el OpenAPI canónico de versión de negocio 2.2.0. Las instrucciones posteriores del usuario introdujeron excepciones concretas: tarifa base para Booking y check-in temporal para pruebas. Estas excepciones se documentan; no se presentan como cumplimiento literal de todas las reglas originales. Los diseños antiguos se usan como antecedentes, no como inventario actualizado.

**Criterio humano:** separar norma, ejemplo, diseño, código y despliegue. Si dos fuentes discrepan, no resolver la contradicción por intuición. **Ejemplo:** que el reto se llame «2» no determina por sí mismo la ruta de un callback externo; se necesita confirmación del equipo consumidor.

**Evidencia:** L, títulos de los ocho HTML; C, `contracts/canonical/rda2-v2.2.0/`; C, `docs/precios-booking-base.md` y `docs/checkin-modo-pruebas.md`. **Actividad:** dibujar una pirámide con contrato, acuerdos posteriores, implementación y pruebas.

### Ficha de auditoría humana

**Concepto:** Fuentes distintas tienen autoridad y alcance distintos.

**Aplicación en Kawsay:** Contrato, acuerdos posteriores, prácticas y runtime conviven.

**Criterio humano:** Separar material académico de capacidad desplegada.

**Evidencia y alcance:** Temario, ocho prácticas y documentación local.

**Fallo, mitigación o pendiente:** Una propuesta antigua puede describir otra arquitectura.

**Conclusión:** Citar la fuente y su vigencia.


---

## Folio 03 — Responsabilidad humana frente a la inteligencia artificial

**Bloque:** Marco inicial — Proyecto y auditoría humana.

La IA se utilizó como apoyo para proponer código, analizar errores, diseñar pruebas y preparar despliegues. La responsabilidad técnica exige revisar la salida antes de incorporarla. Un bloque de código coherente puede contener una ruta inventada, una regla de otro proyecto o una operación peligrosa sobre datos reales. Por eso el criterio humano consiste en contrastar la propuesta con los contratos y las condiciones concretas del hotel.

El historial contiene decisiones útiles para la defensa: no copiar literalmente la arquitectura Angular de una compañera cuando este frontend es React; no inventar un endpoint de check-out; no regenerar clientes para mostrar datos; no modificar reservas históricas al cambiar impuestos; y no confundir disponibilidad comercial con habitación físicamente limpia. Son decisiones de alcance y responsabilidad, no simples tareas de programación.

Un prompt responsable entrega contexto, entradas válidas, restricciones, invariantes y criterio de aceptación. Debe solicitar que la IA declare supuestos y que no exponga secretos. Después se revisan diferencias, casos negativos y efectos externos. La aprobación humana no queda demostrada por la existencia de un archivo generado: requiere comprensión y una decisión registrada.

```text
Necesidad humana → contrato y restricciones → propuesta IA
       ↑                                      ↓
 aceptación o rechazo ← prueba y revisión ← cambio propuesto
```

**Pregunta de auditoría:** ¿puedo explicar sin leer el código qué reserva se modifica y qué datos se conservan? Si no puedo, todavía no estoy listo para aprobarla. **Evidencia:** H, conversación; C, documentos de comparación. **Registro:** escribir un ejemplo aceptado y otro rechazado, indicando el motivo. No atribuirse una revisión personal que aún no se haya realizado.

### Ficha de auditoría humana

**Concepto:** La IA propone; una persona revisa y asume responsabilidad.

**Aplicación en Kawsay:** Se aceptaron mejoras y se rechazaron rutas inventadas.

**Criterio humano:** Registrar motivos de aceptación, corrección o rechazo.

**Evidencia y alcance:** Historial y documentos de comparación.

**Fallo, mitigación o pendiente:** Copiar otro proyecto puede introducir reglas ajenas.

**Conclusión:** No firmar una revisión todavía no realizada.


---

## Folio 04 — Requisitos de negocio e invariantes del hotel

**Bloque:** Marco inicial — Proyecto y auditoría humana.

Los requisitos centrales son publicar alojamientos, cotizar una estancia, reservar sin sobreventa, cancelar de forma idempotente, reconocer al huésped y registrar llegada y salida. La integración añade autenticación, sincronización por noche y trazabilidad de errores. Un requisito funcional describe lo que el sistema hace; uno no funcional establece tiempo, seguridad, disponibilidad o capacidad de recuperación.

Los invariantes son condiciones que no deben romperse: una habitación física no puede asignarse dos veces para la misma noche; la cantidad de huéspedes no debe exceder lo reservado; la cancelación repetida no devuelve cupos dos veces; una cotización no permite cambiar arbitrariamente el total; y una habitación sucia no debe entregarse como preparada. Un botón habilitado en pantalla no reemplaza estas validaciones del backend.

El contrato pide cotización válida durante treinta minutos y creación de reserva dentro de tres segundos. La primera condición aparece en la lógica de precios. La segunda requiere medición bajo condiciones reales: usar réplicas mínimas cero puede provocar arranques fríos. Una muestra rápida no demuestra el límite para todas las solicitudes. El cuaderno registra esa tensión en lugar de ocultarla.

**Caso demostrativo:** dos habitaciones, dos noches y tarifa de USD 50 implican un subtotal de USD 200. Si la orden recibida tiene una habitación y dos adultos, no se debe mostrar artificialmente el caso esperado de cuatro adultos. La auditoría contrasta la solicitud real con el registro real.

**Criterio humano:** antes de aprobar un cambio, escribir qué invariante protege. **Evidencia:** C, `ms_inventory.cjs`, `ms_orders.cjs`, `ms_pricing.cjs`. **Actividad:** construir una tabla requisito–invariante–prueba–resultado, sin incluir datos personales reales.

### Ficha de auditoría humana

**Concepto:** Los invariantes protegen reglas que deben mantenerse.

**Aplicación en Kawsay:** Stock, aforo, precios y estados condicionan reservas.

**Criterio humano:** Definir resultado esperado antes de aprobar cambios.

**Evidencia y alcance:** Servicios de inventario, órdenes y precios.

**Fallo, mitigación o pendiente:** Un botón habilitado no demuestra validez comercial.

**Conclusión:** Evaluar requisitos funcionales y no funcionales.


---

## Folio 05 — Arquitectura de contexto: actores y sistemas externos

**Bloque:** Marco inicial — Proyecto y auditoría humana.

Kawsay es un proveedor de alojamiento y Booking Central es el orquestador externo. El huésped utiliza Booking para buscar o reservar y el personal del hotel utiliza Kawsay para administrar y recibir huéspedes. La web Kawsay puede ofrecer su propio canal de consulta y operación. CloudAMQP transporta eventos de stock; Supabase almacena datos; Docker Hub distribuye imágenes; Azure ejecuta servicios; y Vercel publica la web con su puente servidor.

Cada relación tiene un propósito distinto. Una imagen en Docker Hub no ejecuta el negocio. Un mensaje confirmado por RabbitMQ no demuestra que la interfaz de Booking ya se actualizó. El portal de Supabase permite consultar tablas, pero no sustituye las reglas de reserva de los microservicios. El navegador tampoco debe recibir credenciales de administración de la nube.

```text
Huésped → Booking Central ── REST HTTPS ──→ Nodo Kawsay
                                             ↑
Recepción → Web Kawsay → BFF servidor ────────┘
                                             │
              Supabase ← microservicios → CloudAMQP
                                             │
                                      Booking recibe stock
```

**Criterio humano:** identificar límites de confianza. Booking es externo; que una petición venga de su interfaz no permite omitir autorización. El personal de recepción necesita un rol distinto del cliente. La comunicación debe transmitir solo la información necesaria.

**Evidencia:** C, `azure-web.ts`, `gateway.cjs`, `worker.cjs`; H, despliegues descritos. **Actividad:** dibujar este contexto y marcar en rojo los puntos donde cruza una credencial. No escribir su valor. **Aceptación:** poder explicar quién llama, por qué canal y quién es propietario del dato.

### Ficha de auditoría humana

**Concepto:** El contexto muestra actores y fronteras de confianza.

**Aplicación en Kawsay:** Booking, personal, Kawsay y proveedores tienen papeles distintos.

**Criterio humano:** Reconocer quién es dueño de cada dato.

**Evidencia y alcance:** BFF, gateway y trabajador de stock.

**Fallo, mitigación o pendiente:** Confirmar mensajes no garantiza actualización de una pantalla.

**Conclusión:** Explicar cada conexión sin divulgar secretos.


# Semana 7 — Contratos, esquemas y compatibilidad

Se parte de los antecedentes REST, gRPC y GraphQL de las prácticas para contrastar el contrato canónico, AJV, versionamiento y reglas de precio. Las prácticas anteriores son antecedentes; no se afirma que todas se hayan impartido en la semana 7.

## Folio 06 — API base, NestJS y documentación

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

La práctica inicial enseña a construir una API NestJS y habilitar Swagger. Su aprendizaje principal es hacer explícito el acuerdo entre quien llama y quien implementa. La documentación generada desde decoradores es code-first: nace del código. Diseñar las operaciones antes de implementarlas es una disciplina API-first, pero no convierte automáticamente toda documentación generada en schema-first.

En Kawsay existe un backend NestJS y un contrato propio anterior. La integración de Alojamientos añadió un OpenAPI canónico externo. La auditoría debe distinguir ambas capas y no presentar todas las rutas antiguas como endpoints de Booking v2. El runtime de microservicios es Express/Node con módulos `.cjs`; no sería correcto describir cada servicio como una aplicación NestJS completa solo porque el repositorio comenzó con NestJS.

**Ejemplo de revisión humana:** un GET de recurso inexistente debe producir un error previsto, no un 500 por desreferenciar un objeto ausente. Swagger permite explorar, pero un ejemplo visible no demuestra que la persistencia o la autorización funcionen. Hay que contrastar definición, controlador o router y respuesta.

**Entrada para IA propuesta:** «Identifica las rutas y capas existentes; no generes controladores individuales fuera del alcance autorizado». Esta restricción evita añadir infraestructura redundante cuando bastaba implementar el adaptador del contrato.

**Evidencia:** L, `practica semana 1 (1).html`; C, `src/main.ts`, `contract.ts` y `canonical-router.ts`. **Actividad:** escribir la diferencia entre URL, método, esquema y regla de negocio. **Conclusión:** documentar bien reduce ambigüedad, pero la prueba requiere observar comportamiento y revisar la implementación.

### Ficha de auditoría humana

**Concepto:** API-first y code-first describen decisiones diferentes.

**Aplicación en Kawsay:** NestJS y OpenAPI externo coexisten con runtime Express.

**Criterio humano:** Evitar atribuir el mismo framework a todas las capas.

**Evidencia y alcance:** Práctica inicial, arranque y routers.

**Fallo, mitigación o pendiente:** Swagger visible no demuestra persistencia ni permisos.

**Conclusión:** Contrastar documentación con comportamiento.


---

## Folio 07 — CRUD, recursos y errores HTTP

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

La práctica CRUD distingue GET, POST, PUT, PATCH y DELETE. GET consulta; POST normalmente crea o ejecuta una operación; PUT reemplaza la representación prevista; PATCH modifica una parte; DELETE elimina según las reglas del recurso. En integración no debe elegirse el método por comodidad: se respeta el contrato del consumidor, incluida la cancelación mediante POST y la respuesta acordada.

En Kawsay hay administración de alojamientos y operaciones de reserva. Actualizar capacidad no equivale a sobrescribir un número aislado. Si existen unidades comprometidas, reducir capacidad exige retirar solo las libres y mantener las reservas históricas. El formulario puede mostrar una validación, pero la protección decisiva pertenece al backend transaccional.

Un 400 señala estructura o parámetros inválidos según el contrato; 401 corresponde a autenticación inválida o ausente; 403 a permisos insuficientes; 404 a recurso inexistente; 409 a conflicto de estado o stock; y 422 a determinadas validaciones de negocio. No todos los errores deben convertirse en 500. Una respuesta 204 no debe llevar cuerpo, mientras que las cancelaciones válidas integradas utilizan 200 con datos del resultado.

**Idempotencia:** repetir una eliminación puede producir otro código de respuesta sin generar otra eliminación; en compras, la idempotencia tiene un mecanismo contractual más estricto con clave y fingerprint. No confundir esos casos.

**Evidencia:** L, práctica semana 2; C, `canonical-router.ts`, `ms_rooms.cjs`, `ms_inventory.cjs`. **Actividad:** preparar cinco ejemplos HTTP ficticios con respuesta esperada. **Criterio humano:** no ejecutar DELETE ni PATCH sobre alojamientos reales para llenar el cuaderno; usar revisión o un entorno aislado autorizado.

### Ficha de auditoría humana

**Concepto:** Los métodos HTTP expresan acciones sobre recursos.

**Aplicación en Kawsay:** Administración y reservas siguen sus propios contratos.

**Criterio humano:** Respetar estados, historial y capacidad comprometida.

**Evidencia y alcance:** Práctica CRUD y routers de negocio.

**Fallo, mitigación o pendiente:** Un cambio parcial puede romper asignaciones si se aplica sin reglas.

**Conclusión:** Revisar también errores, no solo respuestas exitosas.


---

## Folio 08 — gRPC, Protobuf y límites de lo demostrado

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

La práctica gRPC presenta un contrato `.proto`, métodos unary, server streaming y códigos de estado propios. En unary hay una solicitud y una respuesta; en server streaming una solicitud produce una secuencia de mensajes. Protobuf describe campos numerados y tipos; esos números forman parte de la compatibilidad del mensaje. No deben reutilizarse para significados distintos al evolucionar el esquema.

REST suele intercambiar JSON legible sobre HTTP; gRPC normalmente emplea Protobuf y HTTP/2. El tipado del contrato ayuda a generar clientes, pero no valida por sí mismo aforo, dinero o reglas comerciales. Un `NOT_FOUND` de gRPC debe interpretarse según el adaptador, sin asumir que es literalmente una respuesta HTTP 404.

En el repositorio existen contratos proto y dependencias gRPC. Sin embargo, el flujo actual de los ocho servicios utiliza RPC como nombre de una función de comandos sobre HTTP/JSON. **RPC no significa automáticamente gRPC.** El envío de stock operativo inspeccionado es REST y RabbitMQ. No se acredita un servidor gRPC desplegado ni streaming funcional de Alojamientos con solo encontrar un archivo de contrato.

**Criterio humano:** exigir dirección del listener, método real, autenticación, cliente y evidencia de ejecución antes de marcar gRPC como implementado. Si se pidiera incorporarlo, debe prepararse en una tarea separada sin alterar el flujo actual.

**Evidencia:** L, `web-practica (4).html`; C, contratos `.proto`, `shared.cjs` y `worker.cjs`. **Actividad:** dibujar cliente → método unary → respuesta y cliente → método streaming → tres mensajes. Anotar «laboratorio; despliegue en Alojamientos no acreditado».

### Ficha de auditoría humana

**Concepto:** gRPC requiere transporte, contratos y ejecución comprobables.

**Aplicación en Kawsay:** Los comandos actuales inspeccionados viajan por HTTP/JSON.

**Criterio humano:** No interpretar el nombre RPC como prueba de gRPC.

**Evidencia y alcance:** Práctica gRPC, proto y shared.cjs.

**Fallo, mitigación o pendiente:** Dependencias instaladas no prueban listener operativo.

**Conclusión:** Registrar gRPC de Alojamientos como no acreditado.


---

## Folio 09 — GraphQL, resolvers y adaptación de datos

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

GraphQL permite al cliente solicitar campos de un esquema y componer consultas. Un resolver obtiene el dato de una fuente: memoria, base o API REST. La práctica conecta resolvers con un API externo y muestra por qué deben fijarse versiones compatibles y registrar correctamente módulos HTTP. La ventaja de seleccionar campos no elimina límites de coste, autorización ni necesidad de controlar consultas complejas.

En un hotel, una consulta podría pedir nombre, ciudad y disponibilidad sin todas las fotografías. Eso sería un ejemplo académico, no una ruta real de nuestro sistema. El frontend Kawsay usa un BFF REST y componentes React. Encontrar un archivo `.graphql` en otra vertical no demuestra que exista un servidor GraphQL ejecutándose en Alojamientos.

La comparación es útil para juzgar decisiones de IA: un cambio de REST a GraphQL tendría impacto en contratos, clientes y pruebas. No se justifica introducirlo únicamente porque aparezca en una práctica o en el proyecto de otra persona. La prioridad actual es conservar interoperabilidad con Booking y no reescribir una integración funcional sin autorización.

**Criterio humano:** separar una demostración de tecnología de un requisito del producto. Si se propusiera GraphQL, pedir un caso de uso medible, una política de autorización por campo y límites para profundidad o complejidad. No atribuir esas políticas al proyecto actual.

**Evidencia:** L, `web-practica-v2 (1).html`; C, BFF `azure-web.ts` y frontend. **Actividad:** escribir una consulta GraphQL ficticia de tres campos y, al lado, la consulta REST realmente usada. Rotular claramente cuál es ejemplo y cuál existe.

### Ficha de auditoría humana

**Concepto:** GraphQL resuelve campos solicitados sobre fuentes de datos.

**Aplicación en Kawsay:** La interfaz actual usa BFF REST.

**Criterio humano:** Exigir necesidad antes de cambiar protocolo.

**Evidencia y alcance:** Práctica GraphQL y adaptador web.

**Fallo, mitigación o pendiente:** Un esquema de otra vertical no prueba servidor del hotel.

**Conclusión:** Conservar compatibilidad con el consumidor real.


---

## Folio 10 — contratos explícitos y versionamiento

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

Un contrato de integración define operaciones, parámetros, esquemas, respuestas, errores y mecanismos de seguridad. OpenAPI describe el API REST; `.proto` describe servicios y mensajes gRPC; un WSDL cumple otro papel contractual en SOAP. Un contrato implícito depende de supuestos del código o conversaciones informales, lo cual aumenta el riesgo de que dos equipos implementen significados diferentes.

En Alojamientos se conserva el contrato canónico en una carpeta versionada. OpenAPI 3.0.3 es la versión de la especificación; 2.2.0 es la versión de negocio; `/api/v2` es el prefijo público; y la etiqueta de una imagen identifica un artefacto desplegable. Son cuatro conceptos distintos. Renombrar una imagen como v2 no cambia una ruta ni demuestra compatibilidad.

Contract-Driven Development implica derivar decisiones del contrato antes de generar adaptadores. El diseño inicial del repositorio es útil como antecedente, pero menciona siete servicios y bases físicas que después evolucionaron. No debe copiarse como descripción literal de la versión actual.

**Casos de industria para explicar:** el versionamiento por fecha o por cabeceras permite estrategias diferentes a rutas `/v1` y `/v2`. Aquí se estudian como alternativas del temario, no como características de Kawsay. SemVer distingue cambios incompatibles, extensiones compatibles y correcciones; la compatibilidad concreta depende también de cómo validan los consumidores.

**Criterio humano:** no aceptar una ruta inventada porque «corresponde al reto 2». **Evidencia:** C, YAML canónico, `canonical-contract.ts`; L, práctica semana 7. **Actividad:** escribir las cuatro versiones del primer párrafo y explicar qué puede cambiar sin obligar a modificar las otras.

### Ficha de auditoría humana

**Concepto:** El contrato formal define comunicación y evolución.

**Aplicación en Kawsay:** OpenAPI 3.0.3, negocio 2.2.0 y ruta v2 son distintos.

**Criterio humano:** No inferir endpoints por el número del reto.

**Evidencia y alcance:** YAML canónico y adaptador de contrato.

**Fallo, mitigación o pendiente:** Confundir versión de imagen con versión del API.

**Conclusión:** Registrar por separado las versiones relevantes.


---

## Folio 11 — JSON Schema, AJV y validación en profundidad

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

JSON Schema describe tipos, campos obligatorios, límites y composición. `allOf` exige satisfacer todas las ramas; `oneOf` exactamente una; `anyOf` al menos una; `not` excluye un esquema. Debe distinguirse el vocabulario de OpenAPI 3.0 de versiones modernas completas de JSON Schema: no son intercambiables sin revisar soporte de herramientas.

El adaptador canónico carga el YAML, registra esquemas en AJV y utiliza validación recursiva de propiedades conocidas. Esto evita aceptar campos inesperados en objetos anidados. Rechazar un campo desconocido es diferente de verificar una cédula o el stock: esas reglas también requieren lógica de negocio.

**Ejemplo:** enviar `solicitadoPor` y `motivo` es coherente con cancelación; añadir un campo inventado para indicar el reembolso puede violar el contrato. El servidor calcula el resultado según la política almacenada, no acepta un porcentaje arbitrario del cliente. Asimismo, una fecha con forma ISO puede ser inexistente, como un día 30 de febrero, y necesita control semántico.

La IA puede proponer `additionalProperties:false` en cada rama de `allOf`, pero aplicarlo ingenuamente puede rechazar propiedades válidas definidas en otra rama. El código reúne propiedades resueltas; la revisión humana debe contrastarlo con combinaciones y referencias reales. Tampoco se afirma cobertura de todos los vocabularios posibles por disponer de una función genérica.

**Evidencia:** C, `canonical-contract.ts`, YAML con `allOf` y `oneOf`; L, `web-practica (2).html`. **Actividad:** preparar un JSON válido y tres inválidos por tipo, campo extra y fecha inexistente. Anotar el error esperado sin enviarlos a producción.

### Ficha de auditoría humana

**Concepto:** El esquema valida estructura; el dominio valida negocio.

**Aplicación en Kawsay:** AJV y controles recursivos revisan entradas canónicas.

**Criterio humano:** Examinar referencias y composición antes de cerrar campos.

**Evidencia y alcance:** Validador y esquemas allOf/oneOf.

**Fallo, mitigación o pendiente:** Una fecha con formato válido puede ser inexistente.

**Conclusión:** Probar tipo, semántica y campos adicionales.


---

## Folio 12 — Compatibilidad, Registry, Avro y Protobuf

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

Backward compatibility permite que un lector nuevo trate datos antiguos; forward permite que lectores antiguos manejen datos nuevos dentro de las reglas del formato; full combina ambas. Las variantes transitivas comparan con el conjunto relevante de versiones anteriores, no solo con la inmediatamente previa. NONE desactiva esa exigencia automática, pero no elimina el riesgo empresarial.

Agregar un campo opcional parece compatible, aunque un consumidor que rechaza campos adicionales podría fallar. Agregar un campo obligatorio a la entrada puede romper clientes existentes. Cambiar el tipo de dinero de string decimal a número altera representación y precisión. Por eso la compatibilidad se analiza por dirección de datos, formato y comportamiento del consumidor.

Avro es frecuente en ecosistemas de eventos como Kafka y utiliza esquemas para leer y escribir datos. Protobuf utiliza números de campo y reglas de evolución. JSON Schema valida documentos JSON. El proyecto actual no demuestra Kafka, Avro ni Schema Registry operativos. Mantener contratos en Git es útil, pero no equivale a un servicio Registry que imponga políticas de compatibilidad.

**Criterio humano:** rechazar que una prueba del esquema actual sea presentada como prueba de compatibilidad histórica. Es necesario comparar versiones y verificar consumidores. Stripe y GitHub sirven como ejemplos teóricos de estrategias de versión, sin trasladarles automáticamente nuestra arquitectura.

**Evidencia:** C, pruebas del contrato actual y CI; P, verificador de cambios incompatibles. **Actividad:** dibujar dos lectores y dos versiones de mensaje con flechas backward/forward. Redactar una propuesta de gate que falle al hacer obligatorio un campo nuevo, indicando que aún no está integrado al pipeline.

### Ficha de auditoría humana

**Concepto:** Compatibilidad depende del lector, escritor y formato.

**Aplicación en Kawsay:** Hay contratos versionados, sin Registry operativo acreditado.

**Criterio humano:** No equiparar esquema actual válido con compatibilidad histórica.

**Evidencia y alcance:** Contratos y workflow inspeccionados.

**Fallo, mitigación o pendiente:** Un campo opcional puede romper consumidores estrictos.

**Conclusión:** Proponer comparación entre versiones como gate.


---

## Folio 13 — Precios, cotización y excepción fiscal de Booking

**Bloque:** Semana 7 — Contratos, esquemas y compatibilidad.

El precio debe calcularse con importes decimales y conservarse en la orden. Se utiliza Decimal para dinero y se devuelven strings con dos decimales donde el contrato lo exige. El total de una reserva no debe reconstruirse usando el precio actual del catálogo después de contratarla. La cotización congela condiciones durante treinta minutos, pero no retiene habitaciones durante todo ese plazo; la compra vuelve a validar y asignar inventario.

El usuario solicitó transmitir a Booking la tarifa base sin añadir nuevamente IVA ni tasa municipal. Se documentó `BOOKING_TAX_COLLECTION=central` para ese canal. La web propia conserva su política previa y el canal se reconoce mediante una firma HMAC del BFF, no por un campo que el navegador pueda elegir. Las cotizaciones de canales diferentes no deben intercambiarse.

**Ejemplo:** USD 50 × 3 noches × 1 habitación = USD 150 para el canal Booking. En la política anterior de la web, el ejemplo documentado suma USD 22,50 de IVA y USD 6 de tasa, total USD 178,50. Eso no demuestra qué cargos adicionales aplica Booking en su propia pantalla.

Esta modificación es una excepción explícita a la regla fiscal original, aunque las rutas y esquemas REST se conserven. No es una certificación tributaria. Las reservas históricas mantienen sus importes acordados.

**Evidencia:** C, `ms_pricing.cjs`, `central-tax-collection.sql`; H, pruebas por canal. **Actividad:** resolver los casos de una y dos habitaciones. **Criterio humano:** no llamar cumplimiento contractual completo a un cambio comercial que requiere acuerdo entre equipos.

### Ficha de auditoría humana

**Concepto:** Dinero exacto y cotización conservan condiciones contratadas.

**Aplicación en Kawsay:** Booking recibe tarifa base mediante política de canal.

**Criterio humano:** Documentar la excepción fiscal sin alterar historia.

**Evidencia y alcance:** Precios, migración fiscal y pruebas históricas.

**Fallo, mitigación o pendiente:** Añadir cargos otra vez distorsiona la tarifa acordada.

**Conclusión:** No certificar cargos centrales ni cumplimiento tributario.


# Semana 8 — Gateway, componentes y despliegue

Se estudia la arquitectura real de Kawsay, la propiedad de datos y la función del gateway propio y del BFF. SOAP, Kong y Service Mesh se comparan como antecedentes o alternativas, sin atribuirles un despliegue inexistente.

## Folio 14 — Componentes y responsabilidades de los ocho servicios

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

El diseño inicial describía siete servicios de dominio. La incorporación de huéspedes produjo ocho, más un gateway: nueve procesos desplegables. Catálogo administra propiedades y contenido; habitaciones administra tipos y unidades físicas; inventario conserva cupos y asignaciones por noche; precios calcula planes y cotizaciones; órdenes coordina reservas e idempotencia; clientes conserva fichas de huéspedes; recepción gestiona estancias y notificaciones; limpieza administra preparación de las unidades.

El gateway valida y distribuye solicitudes. No es una novena base de negocio. El BFF adapta la interfaz web al API integrado y conserva secretos del lado servidor. Separar responsabilidades permite cambiar una vista sin reescribir la Saga ni permitir que el navegador manipule directamente el inventario.

```text
                        GATEWAY
          ┌───────────────┼────────────────┐
       Catálogo        Órdenes          Recepción
          │          /    │    \            │
     Habitaciones  Precios Inventario Clientes
                          │                │
                          └──── Limpieza ──┘
```

El dibujo representa relaciones principales, no todos los llamados posibles. Cada servicio persiste en su propio esquema y se comunica mediante comandos internos autenticados. El runtime contiene utilidades compartidas, pero esto no autoriza lecturas directas de tablas ajenas. Tampoco debe afirmarse que se implementaron exactamente las carpetas de una propuesta antigua si el código real utiliza módulos `.cjs`.

**Criterio humano:** clasificar una nueva regla por propietario antes de pedir código a la IA. Una corrección de tarifa pertenece a precios; una foto pertenece a catálogo. **Evidencia:** C, `microservices/runtime/` y `main.cjs`. **Actividad:** explicar qué fallaría si inventario y limpieza decidieran estados contradictorios sin coordinarse.

### Ficha de auditoría humana

**Concepto:** Cada servicio debe tener responsabilidad y datos propios.

**Aplicación en Kawsay:** Existen ocho servicios de dominio y un gateway.

**Criterio humano:** Asignar la regla al propietario adecuado.

**Evidencia y alcance:** Runtime y módulos de cada dominio.

**Fallo, mitigación o pendiente:** Una propuesta inicial de siete servicios quedó desactualizada.

**Conclusión:** Dibujar la estructura realmente implementada.


---

## Folio 15 — Despliegue, contenedores y coste responsable

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

La evolución pasó por App Service y luego por Azure Container Apps con imágenes privadas de Docker Hub. Los scripts describen nueve aplicaciones, mínimo cero y máximo una réplica, en Brasil Sur. Docker Desktop construye imágenes Linux; `push` las publica y `pull` verifica que pueden descargarse. Azure necesita su propia credencial para acceder al repositorio privado, independiente de la sesión visual de Docker Desktop.

```text
Código → construcción → imagen Linux → Docker Hub privado
                                           │ pull
                       Azure Container Apps: gateway + 8 servicios
                                           │
                                        Supabase
Web/BFF en Vercel ─── HTTPS ────────────────┘
```

Escalar a cero reduce ejecución ociosa, pero no equivale a coste nulo. Pueden existir cargos de almacenamiento, tráfico, automatización y recursos antiguos conservados. App Service mantiene el coste del plan aunque se detenga una aplicación. La documentación indica conservar el endpoint anterior hasta que Booking cambie su registro. La auditoría no elimina esos recursos porque cortaría una integración que todavía puede utilizarlos.

También se documentó una diferencia del entorno Express: los FQDN reales no usan el sufijo interno supuesto inicialmente y no se admiten Jobs del mismo modo. Se utilizó Logic Apps para despertar dependencias periódicamente y permitir reintentos durables.

**Criterio humano:** no aceptar promesas de «cero créditos» ni «latencia garantizada» basadas solo en Docker. **Evidencia:** C, `deploy-containerapps.cjs`, `containerapps-recovery.cjs`; H, verificación de imágenes y escala. **Actividad:** dibujar los componentes que siguen costando cuando no hay solicitudes. No ejecutar cambios para esta auditoría.

### Ficha de auditoría humana

**Concepto:** Una imagen distribuible no equivale a ejecución gratuita.

**Aplicación en Kawsay:** Docker Hub privado alimenta Container Apps.

**Criterio humano:** Contrastar ahorro, disponibilidad y latencia.

**Evidencia y alcance:** Scripts de despliegue y antecedentes de verificación.

**Fallo, mitigación o pendiente:** Escala cero y recursos antiguos conservan riesgos y costes.

**Conclusión:** No prometer coste cero ni tiempo garantizado.


---

## Folio 16 — Modelo de datos y propiedad por servicio

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

La persistencia actual de dominio se organiza como Schema-per-Service en Supabase: `ms_catalog`, `ms_rooms`, `ms_inventory`, `ms_orders`, `ms_clients`, `ms_reception`, `ms_pricing` y `ms_housekeeping`. No son ocho bases físicas independientes en la situación actual. Son esquemas separados, con roles dedicados y permisos sobre el esquema propio. Las cuentas de acceso de la web se conservaron en el proyecto de identidad anterior.

```text
ms_catalog.hotels ── identificador de hotel ──→ ms_orders.orders
ms_rooms.rooms ───── identificador de unidad → ms_inventory.room_night_usage
ms_clients.clients ─ identificador de huésped → ms_orders.orders
ms_orders.orders ─── identificador de orden ──→ ms_reception.stays
ms_housekeeping.room_readiness ← unidad física
```

Las flechas son referencias de integración; no suponen claves foráneas compartidas ni acceso SQL cruzado entre servicios. El servicio propietario responde consultas y comandos. Inventario conserva registros auxiliares de outbox y entregas; órdenes conserva idempotencia; recepción conserva claves digitales cifradas y notificaciones. Esos datos auxiliares son esenciales para recuperar operaciones después de un reinicio.

**Fallo observado:** buscar huéspedes solo en el esquema `public` hacía parecer que no existían clientes. La mitigación fue explicar el selector de esquemas y distinguir una ficha de huésped de una cuenta que inicia sesión. No se debía crear una tabla duplicada para satisfacer una captura.

**Criterio humano:** revisar permisos reales, no solo nombres de carpetas. **Evidencia:** C, SQL de `docs/rda2/sql/`, `shared.cjs`; H, migración regional. **Actividad:** dibujar ocho cajas y anotar dos tablas por esquema usando el inventario de fuentes.

### Ficha de auditoría humana

**Concepto:** La propiedad de datos limita el acoplamiento.

**Aplicación en Kawsay:** El dominio usa esquemas y roles dedicados en Supabase.

**Criterio humano:** No confundir cuenta web con ficha de huésped.

**Evidencia y alcance:** SQL y documentación de datos.

**Fallo, mitigación o pendiente:** Buscar solo en public puede ocultar tablas de dominio.

**Conclusión:** Consultar el esquema correcto y proteger datos personales.


---

## Folio 17 — SOA, SOAP, ESB y mensajería

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

La práctica del Reto 1 integra un servicio SOAP, WSDL, RabbitMQ y una interfaz MVC. SOAP utiliza mensajes XML definidos por un contrato WSDL; no es lo mismo que REST con JSON. SOA organiza capacidades reutilizables; un bus puede mediar eventos o mensajes entre participantes. RabbitMQ es un broker y su presencia, por sí sola, no demuestra todas las funciones de un ESB empresarial.

El proyecto Kawsay heredó aprendizajes de integración y mensajería, pero la vertical actual inspeccionada integra reservas mediante REST y eventos de stock mediante RabbitMQ. No se debe afirmar que el hotel publica SOAP solo porque el laboratorio lo enseñó. Del mismo modo, React con BFF no es idéntico al frontend MVC de la práctica. Es posible aplicar separación de responsabilidades con tecnologías distintas, siempre que se justifique la elección.

**Diagrama comparativo para dibujar:** laboratorio: navegador → controlador MVC → SOAP/WSDL → evento RabbitMQ → consumidor. Proyecto: navegador → BFF REST → gateway → órdenes/inventario → REST y RabbitMQ. Los dos flujos comparten integración, pero no sus protocolos completos.

**Criterio humano:** conservar el contrato exigido por el socio. Si Booking no requiere SOAP, añadirlo no corrige un fallo de reservas ni aumenta por sí mismo la calidad. La auditoría documenta equivalencias conceptuales y diferencias tecnológicas.

**Evidencia:** L, `web-practica (5).html`; C, `worker.cjs` y `azure-web.ts`. **Actividad:** explicar qué confirma el broker y qué debe confirmar el consumidor final. Es una distinción necesaria para no declarar sincronizado el negocio antes de tiempo.

### Ficha de auditoría humana

**Concepto:** SOA, SOAP y broker no son equivalentes.

**Aplicación en Kawsay:** El flujo actual combina REST con RabbitMQ.

**Criterio humano:** Distinguir aprendizaje previo de tecnología activa.

**Evidencia y alcance:** Práctica del Reto 1 y worker de stock.

**Fallo, mitigación o pendiente:** Un broker no acredita por sí solo un ESB completo.

**Conclusión:** Comparar funciones sin inventar protocolos desplegados.


---

## Folio 18 — Gateway, proxy, BFF y Aggregator

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

Un reverse proxy reenvía solicitudes; un BFF adapta el backend a una experiencia de cliente; un Aggregator combina respuestas de varios servicios. El gateway puede concentrar autenticación, validación, límites y enrutamiento. Esos patrones se combinan, pero conviene mantener las decisiones comerciales en los servicios propietarios para evitar un gateway que absorba todo el dominio.

En Kawsay, el frontend React llama al BFF servidor, que agrega identidad web y credenciales privadas. El gateway dirige las operaciones a los servicios. El health agregado consulta dependencias y utiliza una muestra reciente cuando está configurada. La caché de salud no es una caché general de reservas ni autoriza reutilizar datos personales entre usuarios.

```text
Pantalla React → BFF web → Gateway
                   │          ├→ Catálogo
          identidad firmada   ├→ Precios + Inventario
                              └→ Órdenes + Recepción
```

El fallo de un componente de entrada puede afectar todas las consultas externas aunque las bases sigan disponibles. La práctica Kong demuestra ese punto único de fallo. En el proyecto existe gateway propio, no una instalación de Kong acreditada. Decir que ambos realizan funciones semejantes es válido; decir que son el mismo producto sería incorrecto.

**Criterio humano:** revisar que una respuesta agregada conserve el significado de los campos. No convertir dos noches en dos habitaciones ni ocultar niños al adaptar la orden. **Evidencia:** C, `azure-web.ts`, `gateway.cjs`, `ReservationDetails.jsx`. **Actividad:** marcar en el dibujo dónde se autentica el usuario y dónde se calcula el precio. Explicar por qué no debe calcularse el total final en el navegador.

### Ficha de auditoría humana

**Concepto:** Proxy, BFF y Aggregator resuelven necesidades distintas.

**Aplicación en Kawsay:** BFF servidor y gateway adaptan y componen servicios.

**Criterio humano:** Conservar el significado de cantidades e identidad.

**Evidencia y alcance:** azure-web.ts y gateway.cjs.

**Fallo, mitigación o pendiente:** Una adaptación puede ocultar niños o confundir noches.

**Conclusión:** Mantener cálculo final en el propietario del negocio.


---

## Folio 19 — Kong, Apigee, Nginx y gobierno del API

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

La práctica semana 8 usa Kong en modo DB-less, configuración declarativa, rutas, servicios, rate limiting y correlación. DB-less evita una base de configuración propia para ese modo, pero no significa que los servicios de negocio no tengan datos. Kong permite plugins; Apigee ofrece otra plataforma de gestión; Nginx puede actuar como proxy y balanceador con su propio alcance. La selección depende de operación y requisitos, no de una clasificación simplista entre «bueno» y «malo».

Kawsay dispone de validación y rate limiting en el router canónico. El contador inspeccionado es local al proceso, por lo que no debe describirse como una cuota global distribuida. Al escalar o reiniciar, las características de ese límite cambian. La frecuencia de búsquedas de dirección tiene un control específico adicional, distinto del límite general.

La gobernanza incluye inventario de APIs, propietarios, versiones, deprecación y revisión de cambios. JWT y API Key son mecanismos distintos de autenticación; su presencia no garantiza por sí misma protección frente a todos los riesgos OWASP. Un canary por rutas requiere política de reparto, versión alternativa, métricas y reversión. No se encontró acreditado ese despliegue en el proyecto actual.

**Criterio humano:** no introducir Kong en producción como parte de una auditoría documental. Primero se justificaría el beneficio y se ensayaría la compatibilidad sin cortar el endpoint existente. **Evidencia:** L, `web-practica (3).html`; C, `canonical-router.ts`; P, gateway gestionado y canary. **Actividad:** comparar tres columnas: función estudiada, implementación propia equivalente y capacidad todavía ausente.

### Ficha de auditoría humana

**Concepto:** La gobernanza coordina rutas, límites y evolución.

**Aplicación en Kawsay:** Existe gateway propio con límite local.

**Criterio humano:** No declarar Kong por semejanza funcional.

**Evidencia y alcance:** Práctica Kong y router canónico.

**Fallo, mitigación o pendiente:** Contador local no equivale a cuota distribuida.

**Conclusión:** Distinguir control implementado de plataforma propuesta.


---

## Folio 20 — Service Mesh, este-oeste y aislamiento real

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

El tráfico norte-sur cruza el límite del sistema, por ejemplo Booking hacia el gateway. El tráfico este-oeste comunica servicios internos. Un Service Mesh añade capacidades de comunicación, identidad y telemetría mediante un plano de datos y un plano de control. El patrón sidecar coloca un proxy junto a cada carga; Envoy es un proxy utilizado por algunas soluciones. Istio y Linkerd son alternativas del temario, no sinónimos del simple uso de contenedores.

En el proyecto los comandos internos viajan por HTTPS y requieren una clave interna. No se acredita un mesh, mTLS entre servicios ni identidad criptográfica distinta por cada llamador. La clave compartida permite una frontera de autenticación, pero su compromiso afecta a varios servicios; no debe presentarse como Zero Trust completo.

La documentación del entorno Express registra que `/health` de servicios considerados internos respondió desde Internet, mientras `/command` rechazó llamadas sin credencial. El criterio humano consiste en reconocer esa diferencia: configurar ingreso interno no equivale a demostrar aislamiento de red. Tampoco hay que exagerar: un health público sin datos personales no es igual a una base expuesta.

**Diagrama:** Booking → gateway es norte-sur; gateway → órdenes → inventario es este-oeste. Dibujar una línea de confianza y anotar controles reales y controles propuestos.

**Evidencia:** C, `main.cjs`, despliegue y documento de migración; H, comprobaciones previas; P, mesh o aislamiento estricto. **Actividad:** describir cuándo el coste y complejidad de un mesh serían justificables. La auditoría no lo instala ni cambia redes.

### Ficha de auditoría humana

**Concepto:** Norte-sur y este-oeste cruzan límites diferentes.

**Aplicación en Kawsay:** HTTPS y clave interna protegen comandos.

**Criterio humano:** Verificar aislamiento efectivo, no solo etiquetas.

**Evidencia y alcance:** Runtime y documentación de Container Apps.

**Fallo, mitigación o pendiente:** Health accesible externamente limita la afirmación de red privada.

**Conclusión:** No acreditar mesh o mTLS inexistentes.


---

## Folio 21 — Publicación, búsqueda e inventario por noche

**Bloque:** Semana 8 — Gateway, componentes y despliegue.

Crear un alojamiento necesita coordinar contenido, habitaciones, planes y cupos. Publicar una ficha sin precio o sin inventario podría generar resultados engañosos. El aprovisionamiento dispone de estados recuperables y pruebas que evitan exponer una propiedad incompleta. La web muestra datos de administración; Booking consulta el API integrado y puede aplicar sus propios filtros, cachés o reglas.

La disponibilidad se evalúa para cada noche del intervalo de entrada incluida y salida excluida. Una estancia del 15 al 17 consume las noches del 15 y 16. Si se solicitan dos habitaciones, deben existir dos unidades utilizables durante todas las noches, además del aforo suficiente. La cantidad física de habitaciones no es idéntica al cupo libre de una búsqueda concreta.

**Incidente del historial:** un alojamiento publicado no aparecía en Booking. Se compararon ciudad, fechas, número de habitaciones y ocupantes. Una captura con Quito y cuatro habitaciones no era equivalente a otra búsqueda en Guayaquil o con una habitación. La mitigación correcta fue reproducir criterios y examinar la respuesta, no borrar y recrear el hotel ni culpar automáticamente al socio.

**Criterio humano:** distinguir ficha publicada, inventario disponible y visualización en el consumidor. Si el nodo responde el hotel y Booking no lo muestra, se requiere evidencia de ambos lados. No certificar la interfaz ajena desde nuestra base.

**Evidencia:** C, `hotel-provisioning.cjs`, `ms_pricing.cjs`, `ms_inventory.cjs`; H, diagnósticos de catálogo. **Actividad:** dibujar una tabla de dos habitaciones por tres noches y tachar una unidad ocupada para explicar el mínimo disponible de la estancia.

### Ficha de auditoría humana

**Concepto:** Publicación y disponibilidad no son el mismo estado.

**Aplicación en Kawsay:** La búsqueda combina ciudad, noches, unidades y aforo.

**Criterio humano:** Reproducir criterios antes de atribuir un fallo.

**Evidencia y alcance:** Aprovisionamiento, precios e inventario.

**Fallo, mitigación o pendiente:** Un hotel puede publicarse y no ser elegible para una búsqueda.

**Conclusión:** Comparar respuesta del nodo y filtros centrales.


# Semana 9 — Pruebas, Saga y verificación del contrato

Los flujos de negocio se utilizan como casos de auditoría: compra, cancelación, huéspedes y presentación de reservas. Se relacionan con pirámide de pruebas, dobles, Pact y CI. Los resultados históricos se separan de casos propuestos y de herramientas pendientes.

## Folio 22 — Saga, compensación y consistencia eventual

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

La práctica de Saga coreografiada relaciona pedido, inventario, pago y notificación mediante eventos. Si falla una etapa, una compensación ejecuta otra acción comercial que deshace sus efectos relevantes. No es un rollback global de todas las bases. La variante orquestada concentra la secuencia en un coordinador; la coreografía distribuye reacciones entre participantes.

En Kawsay, órdenes coordina decisiones de compra con inventario y precios, y existen mecanismos durables de recuperación. No debe describirse el flujo entero como coreografía pura porque la práctica lo sea. El hotel forma parte de una Saga mayor coordinada por Booking, pero no posee el código de todo el orquestador externo.

```text
Booking → Órdenes → validar cotización → Inventario: asignar noches
                    │                         │
                    └─ decisión durable ←────┘
                           │
                 confirmar reserva → stock a Booking
                           │ fallo/compensación
                 cancelar y liberar una sola vez
```

Una caída entre asignar inventario y responder puede dejar una operación pendiente. La mitigación usa decisiones persistidas, reintentos e idempotencia, no simplemente un `try/catch` que borra todo. La prueba debe contemplar reinicios y respuestas perdidas.

**Criterio humano:** comprobar que una compensación conserva historial y no devuelve más habitaciones de las consumidas. No considerar el envío de un correo como confirmación transaccional de reserva. **Evidencia:** L, `web-practica (1).html`; C, `ms_orders.cjs`, `ms_inventory.cjs`; H, 112 comprobaciones aisladas previas. **Actividad:** dibujar flujo feliz y fallo después de asignación, identificando qué base conoce cada decisión.

### Ficha de auditoría humana

**Concepto:** La Saga combina decisiones locales y compensaciones.

**Aplicación en Kawsay:** Órdenes coordina compras con servicios de dominio.

**Criterio humano:** Revisar recuperación después de respuesta perdida.

**Evidencia y alcance:** Código de órdenes e inventario; pruebas históricas.

**Fallo, mitigación o pendiente:** No existe rollback global automático entre todas las bases.

**Conclusión:** Compensar efectos reales una sola vez.


---

## Folio 23 — Compra, idempotencia y concurrencia

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

La compra integrada utiliza `Idempotency-Key` UUID v4. El sistema asocia la clave al contenido relevante de la solicitud y a su resultado. Repetir una petición idéntica devuelve la misma reserva; reutilizar la clave con otro cuerpo debe rechazarse. No basta con guardar la clave en memoria porque un reinicio perdería la protección y podría duplicar una venta.

```text
Solicitud + clave → buscar decisión persistida
      ├─ misma clave/mismo cuerpo → replay
      ├─ misma clave/otro cuerpo → rechazo
      └─ clave nueva → cotización → asignación → decisión durable
```

Inventario debe resolver competencia por el último cupo. Dos clientes pueden leer disponibilidad positiva al mismo tiempo, pero solo uno debe confirmar si queda una unidad. La consulta de disponibilidad es informativa; la asignación transaccional decide. Las pruebas históricas incluyen compras concurrentes, compensación y reinicio de órdenes conservando idempotencia.

Una respuesta HTTP perdida no significa que la compra haya fallado. El consumidor debe reintentar con la misma clave o consultar el identificador conocido. Generar una clave nueva en cada reintento después de un timeout puede crear otra operación comercial. El criterio humano debe exigir que la interfaz distinga fallo de transporte de rechazo definitivo del negocio.

**Evidencia:** C, `ms_orders.cjs`, tablas de idempotencia y `ms_inventory.cjs`; H, `test/microservices.cjs`. **Actividad:** escribir dos líneas de tiempo concurrentes compitiendo por una habitación. Marcar qué sucede cuando la primera respuesta se pierde. No reproducir la carrera contra inventario real durante esta auditoría.

### Ficha de auditoría humana

**Concepto:** Idempotencia distingue reintento de nueva compra.

**Aplicación en Kawsay:** La clave y el contenido se asocian a una decisión persistida.

**Criterio humano:** Considerar concurrencia y respuestas perdidas.

**Evidencia y alcance:** Órdenes, inventario y suite de microservicios.

**Fallo, mitigación o pendiente:** Una clave nueva tras timeout puede duplicar operaciones.

**Conclusión:** No depender de memoria para evitar duplicados.


---

## Folio 24 — Cancelación, referencias y reembolso estable

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

La cancelación admite resolver una orden por UUID técnico, identificador externo local y código de reserva conocido. Un código `BKG-…` de Booking solo puede resolverse si fue recibido y almacenado. No se fabrica una correspondencia a partir de la apariencia del código. Una referencia inexistente devuelve 404; una identificación ambigua requiere tratamiento de conflicto.

La operación válida transiciona a CANCELLED, libera las unidades realmente consumidas y devuelve el resultado según la política de la reserva. Si ya estaba cancelada, responde 200 con `yaCancelada:true`, manteniendo el mismo código de reembolso. Si está en CHECKED_IN o CHECKED_OUT, se rechaza con 409 y `INVALID_STATE_TRANSITION`. Los importes de reembolso y penalidad se formatean como decimales exactos.

**Caso de auditoría:** cancelar dos veces una reserva de dos habitaciones y dos noches no debe liberar ocho usos; solo los cuatro consumidos originalmente. El segundo llamado describe el resultado previo. Un reembolso completo y un caso sin reembolso pueden ser cancelaciones exitosas con 200, porque el código HTTP indica éxito de cancelación y no necesariamente devolución de dinero.

El código `REF-HTL-…` es un identificador del resultado. No prueba que una entidad bancaria haya transferido fondos. La interfaz y el cuaderno deben conservar esa diferencia.

**Evidencia:** C, `ms_orders.cjs`, `canonical-router.ts`; H, pruebas de cancelación por referencias y estados. **Actividad:** tabla de cuatro estados de reserva y su respuesta. **Criterio humano:** no reemplazar una regla comercial por un 500 genérico ni duplicar inventario para aparentar una prueba exitosa.

### Ficha de auditoría humana

**Concepto:** Cancelar cambia estado y puede compensar inventario.

**Aplicación en Kawsay:** Se resuelven referencias conocidas con reembolso estable.

**Criterio humano:** Preservar importes e impedir doble devolución.

**Evidencia y alcance:** Cancelación y pruebas históricas por referencia.

**Fallo, mitigación o pendiente:** Código central no recibido no puede adivinarse.

**Conclusión:** No confundir identificador de reembolso con transferencia bancaria.


---

## Folio 25 — Huéspedes, identidad y prevención de duplicados

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

Booking necesita consultar `GET /api/v2/clientes` por correo y/o identificación y crear una ficha si no existe. El identificador `client_id` lo genera y devuelve nuestro servicio. No debe inventarlo el consumidor ni reutilizarse el ID de una cuenta de acceso como si fuera la ficha del huésped. Una persona puede estar registrada como huésped sin tener usuario y contraseña en la web.

El servicio normaliza correo y documento, valida los formatos aplicables y evita que dos altas concurrentes creen duplicados. Si el correo identifica una ficha y la cédula otra, responde conflicto: fusionar automáticamente podría mezclar identidades. La cédula aplica la regla de verificación implementada; RUC y pasaporte siguen las restricciones correspondientes, sin atribuir validación tributaria integral que el contrato no exige.

**Caso ficticio:** dos solicitudes simultáneas envían el mismo correo y documento. El resultado esperado es una única ficha con el mismo `client_id`. Si una tercera solicitud utiliza ese correo con otro documento, no se debe sobrescribir silenciosamente el registro existente.

**Fallo observado:** no encontrar una tabla `clientes` en `public` no demostraba pérdida de datos. El esquema correcto es `ms_clients` y la tabla es `clients`. Las consultas contienen información personal, por lo que se prefieren conteos o ejemplos anonimizados en la defensa.

**Evidencia:** C, `ms_clients.cjs`, `ms_clients.sql`; H, prueba de altas concurrentes. **Actividad:** dibujar «cuenta de acceso» y «ficha de huésped» como entidades distintas. **Criterio humano:** proteger identidad y evitar que la IA complete datos ausentes con valores ficticios.

### Ficha de auditoría humana

**Concepto:** La ficha del huésped requiere identidad coherente.

**Aplicación en Kawsay:** Clientes normaliza y previene duplicados concurrentes.

**Criterio humano:** Rechazar contradicciones entre correo y documento.

**Evidencia y alcance:** ms_clients.cjs y su esquema.

**Fallo, mitigación o pendiente:** Fusionar fichas automáticamente puede mezclar personas.

**Conclusión:** Utilizar client_id real y datos mínimos.


---

## Folio 26 — Frontend, detalle de reservas y mapa

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

La web original debía consultar las reservas integradas; un panel aislado en Azure no satisfacía por sí mismo esa necesidad. El BFF enlaza la identidad web con los servicios y adapta la representación sin exponer claves al navegador. La vista de reservas ahora muestra habitaciones y huéspedes, y existe un detalle con noches, régimen y referencias. La factura de demostración distingue unidades habitación-noche para evitar interpretar noches como habitaciones.

**Hallazgo del ejemplo histórico:** se esperaba un escenario de dos habitaciones y cuatro adultos, pero la orden inspeccionada tenía una habitación, dos adultos y dos noches, total USD 100. La interfaz debe mostrar lo recibido, no duplicarlo para alcanzar USD 200. La investigación debe comparar el request de Booking con el registro, conservando los datos originales.

El mapa utiliza Leaflet y teselas de OpenStreetMap. La búsqueda usa Nominatim con frecuencia limitada, caché y acción explícita. La atribución es visible. No se inventan coordenadas cuando faltan. El problema de teselas grises se relacionó con dimensiones del diálogo al montar el mapa y se mitigó con invalidación de tamaño y observación de cambios.

**Evidencia:** C, `azure-web.ts`, `ReservationDetails.jsx`, `AddressMap.jsx`, `MapViewport.jsx`; H, pruebas de reapertura y móvil. **Actividad:** dibujar un formulario de reserva con cantidades claramente rotuladas. **Criterio humano:** una corrección visual no debe mutar precios, huéspedes ni inventario. Las pruebas de mapa seleccionaron ubicaciones sin guardar cambios en alojamientos reales.

### Ficha de auditoría humana

**Concepto:** La interfaz debe representar la orden recibida.

**Aplicación en Kawsay:** Detalle de reservas y mapa usan adaptadores existentes.

**Criterio humano:** No inventar cantidades para alcanzar el total esperado.

**Evidencia y alcance:** Componentes de reserva y mapa; pruebas históricas.

**Fallo, mitigación o pendiente:** Mapa gris se mitigó con actualización de dimensiones.

**Conclusión:** Corregir presentación sin alterar negocio.


---

## Folio 27 — pirámide de pruebas y cobertura

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

Las pruebas unitarias aíslan reglas o componentes; las de integración verifican colaboración entre piezas reales; las E2E recorren una experiencia completa. La pirámide propone muchas comprobaciones rápidas de reglas y menos pruebas costosas del sistema completo. No es una obligación matemática, sino una guía para obtener confianza con mantenimiento razonable.

```text
                 / E2E navegador \
                / integración API \
               / reglas y unidades \
```

El proyecto usa Vitest y pruebas de componentes, además de scripts Node para integración y Playwright para navegador. El temario menciona Jest, xUnit, JUnit y pytest como herramientas alternativas: no se acredita que estén todas instaladas. NestJS no obliga a que la suite real utilice Jest. Tampoco debe declararse supertest cuando los scripts usan fetch y servidores de prueba.

El registro histórico de `test/microservices.cjs` contiene 112 comprobaciones de ocho servicios y nueve procesos. Emplea PostgreSQL WASM aislado y un doble para confirms de RabbitMQ. Es una evidencia valiosa de lógica y recuperación, pero no prueba infraestructura real de CloudAMQP ni la latencia actual de Azure. Cobertura de código significa porcentaje medido sobre instrucciones, ramas u otras unidades; contar casos no es un porcentaje de cobertura.

**Criterio humano:** etiquetar entorno, fecha, datos y límites de cada resultado. **Evidencia:** C, `test/unit/`, `test/microservices.cjs`, scripts de navegador; H, ejecuciones previas. **Actividad:** clasificar seis pruebas existentes y explicar qué defecto podría escapar de cada nivel. No ejecutar suites contra producción para obtener nuevas cifras durante esta auditoría.

### Ficha de auditoría humana

**Concepto:** Cada nivel de prueba responde preguntas distintas.

**Aplicación en Kawsay:** Vitest, scripts HTTP y Playwright tienen alcances definidos.

**Criterio humano:** Reportar entorno y límites de cada resultado.

**Evidencia y alcance:** Suites y registro previo de 112 comprobaciones.

**Fallo, mitigación o pendiente:** Un doble del broker no acredita CloudAMQP real.

**Conclusión:** Conteo de casos no es porcentaje de cobertura.


---

## Folio 28 — TDD, snapshots, mocks y mutación

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

TDD propone rojo, verde y refactor: primero una prueba que falla por la capacidad ausente, después la implementación mínima y finalmente mejora estructural. Que existan pruebas al final no demuestra que se haya seguido TDD. El cuaderno no reconstruye una cronología ficticia de desarrollo. Snapshot testing compara representaciones guardadas; es útil para cambios inesperados, pero puede aprobar errores si se actualiza sin revisión.

Los dobles de prueba incluyen stub, mock, fake y spy con propósitos distintos. Un servidor HTTP de prueba puede devolver 401 o 503 para comprobar reintentos. PostgreSQL WASM permite transacciones aisladas; un doble de broker permite probar confirms y fallos. Ninguno sustituye por completo validar certificados, rutas y permisos reales del proveedor.

**Caso humano:** si un mock devuelve siempre 200, la prueba no demuestra cómo se comporta una dependencia caída. Si el test repite exactamente la implementación, puede compartir su mismo error conceptual. Es preferible expresar invariantes: stock final, una sola orden, mismo reembolso y ausencia de fuga de identidad.

Mutation testing modifica intencionalmente operadores o condiciones para evaluar si las pruebas detectan el cambio. No se encontró una herramienta de mutación integrada ni resultados acreditados. Ejecutar mutaciones sobre el código productivo no forma parte de esta auditoría; sería una tarea aislada.

**Evidencia:** C, pruebas con dobles y casos negativos; P, snapshots sistemáticos, historial TDD y mutation testing. **Actividad:** proponer tres mutantes: quitar límite de huéspedes, duplicar devolución de cupos y aceptar firma inválida. Explicar qué test debería fallar, sin alterar archivos del sistema.

### Ficha de auditoría humana

**Concepto:** TDD, snapshots y mutación examinan aspectos diferentes.

**Aplicación en Kawsay:** Hay pruebas con dobles y casos negativos.

**Criterio humano:** No reconstruir una cronología TDD inexistente.

**Evidencia y alcance:** Código de pruebas; mutación aún propuesta.

**Fallo, mitigación o pendiente:** Mocks siempre exitosos pueden ocultar errores reales.

**Conclusión:** Diseñar pruebas desde invariantes, no copiar implementación.


---

## Folio 29 — Contract testing, Pact y consumidor/proveedor

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

Validar una solicitud con AJV prueba que cumple el esquema seleccionado. Contract testing consumidor-proveedor verifica expectativas de interacción entre equipos. Un contrato consumer-driven expresa lo que un consumidor necesita; un enfoque provider-driven parte de la especificación del proveedor. En el proyecto existe validación y pruebas de conformidad del contrato actual, pero no evidencia de Pact Broker, publicación de pactos o `can-i-deploy` operativos.

```text
Consumidor define expectativa → contrato publicado
Proveedor verifica escenarios → resultado asociado a versión
                       → gate de despliegue
```

Pact utiliza matchers para evitar que una prueba dependa de valores accidentales. Postman y Newman permiten colecciones y automatización, pero no producen automáticamente todas las garantías de un flujo Pact. El contract testing bidireccional relaciona especificación del proveedor y expectativas de consumidores; requiere herramientas y proceso, no solo el nombre en documentación.

**Ejemplo de ruptura:** Booking espera `client_id` y el hotel devuelve solo `id`. El servidor podría responder 201 y aun así impedir la integración. Otro caso es cambiar un importe decimal string a número o retirar un alias requerido. Una prueba de interfaz local no basta para detectar todos esos desacuerdos.

**Criterio humano:** no instalar ni publicar contratos de equipo ajeno sin coordinación. La propuesta es incorporar escenarios de huéspedes, creación, cancelación y check-in con versiones identificables. **Evidencia:** C, AJV y suites canónicas; P, Pact/Newman y gates de compatibilidad. **Actividad:** redactar un escenario de proveedor con estado inicial, petición ficticia y campos esperados, indicando expresamente que es una propuesta no ejecutada.

### Ficha de auditoría humana

**Concepto:** Contrato consumidor-proveedor excede validar JSON aislado.

**Aplicación en Kawsay:** AJV verifica esquema actual; Pact completo no está acreditado.

**Criterio humano:** Exigir evidencia antes de declarar integración verificada.

**Evidencia y alcance:** Suites canónicas y revisión del pipeline.

**Fallo, mitigación o pendiente:** 201 con campo equivocado también rompe al consumidor.

**Conclusión:** Proponer Pact coordinado, sin atribuir pruebas ajenas.


---

## Folio 30 — CI/CD y gates antes del despliegue

**Bloque:** Semana 9 — Pruebas, Saga y verificación del contrato.

El workflow inspeccionado de GitHub Actions prepara Node 22, instala dependencias, compila, revisa tipos, ejecuta lint y pruebas unitarias, valida esquema PostgreSQL y ejecuta pruebas de API contra PostgreSQL real de CI. Esto ofrece controles automáticos antes de aceptar cambios. La existencia del YAML no demuestra que la última ejecución remota haya sido exitosa; esa verificación requiere el resultado del servicio de CI.

Hay una brecha concreta: el workflow no incluye todas las pruebas de los microservicios, la comparación de compatibilidad entre versiones, Pact ni mutation testing. El despliegue operativo también utiliza scripts locales y comandos de publicación; no debe describirse como un CD completo y automático si no existe esa cadena declarada y comprobada.

**Gate propuesto:** compilación y lint → unidades → esquema e integración aislada → contrato compatible → imagen identificable → verificación previa → despliegue autorizado → smoke test de lectura. Si un gate falla, no se debería eludir para obtener una captura. Un reporte debe conservar qué versión y entorno fueron probados.

**Criterio humano:** mantener separado el permiso para probar del permiso para publicar. Los ejemplos de las prácticas incluyen commits y pushes, pero esta auditoría no los ejecuta. Además, hay modificaciones y archivos locales no registrados en Git; un commit actual no representa por sí solo todo el estado de trabajo. El manifiesto complementa esa limitación.

**Evidencia:** C, `.github/workflows/ci.yml`, scripts de construcción/despliegue; P, gates adicionales. **Actividad:** dibujar el pipeline con un rombo de aceptación y una salida de rechazo, marcando los pasos que hoy son propuestas.

### Ficha de auditoría humana

**Concepto:** Los gates reducen riesgo antes de publicar.

**Aplicación en Kawsay:** CI compila, revisa y prueba parte del proyecto.

**Criterio humano:** Distinguir YAML existente de ejecución remota exitosa.

**Evidencia y alcance:** Workflow y scripts de publicación.

**Fallo, mitigación o pendiente:** Faltan pruebas de microservicios y compatibilidad en el workflow.

**Conclusión:** No describir CD completo sin cadena comprobada.


# Semana 10 — Observabilidad, fallos y rendimiento

Se revisan señales existentes, entrega de mensajes, latencia regional y recuperación. Se explica qué aportaría una instrumentación completa y por qué correlación y health no equivalen a tener OpenTelemetry, Jaeger o alertas de SLO.

## Folio 31 — Notificación a Booking y dependencia externa

**Bloque:** Semana 10 — Observabilidad, fallos y rendimiento.

La llegada presencial genera una notificación durable hacia el endpoint v2 acordado de reservas en Booking. El payload incluye referencia externa, cliente local, estado `CONFIRMADO_ASISTIDO`, huéspedes reales y datos operativos aplicables. La clave del nodo autentica la comunicación. Una clave distinta puede producir 401; eso no se debe ocultar ni convertir en éxito local de entrega.

Recepción conserva estado de envío, intentos y respuesta. Si el servicio externo falla, el aviso queda pendiente y se reintenta. El botón de reintento administrativo programa los avisos existentes; no crea huéspedes ni llegadas ficticias. La confirmación del check-in local y la confirmación de entrega remota son hechos relacionados pero diferentes.

**Caso negativo:** Booking responde 401 en el primer intento. El trabajador no marca DELIVERED. Con la credencial correcta y un 200 posterior, puede registrar la entrega. La prueba histórica utilizó un servidor de prueba; no demuestra que hoy la credencial externa siga vigente. Ese alcance debe anotarse.

El callback de check-out no tiene URL y cuerpo confirmados por el equipo central en las fuentes revisadas. Aunque el hotel registra salida y sincroniza stock, no se afirma que Booking haya registrado ese mismo estado mediante una notificación de salida inexistente. No se inventa `/checkout` para completar el dibujo.

**Evidencia:** C, `checkin-notifications.cjs`; H, pruebas con 401 y reintentos; P, especificación externa de check-out. **Actividad:** dibujar estados PENDING y DELIVERED con transición condicionada al ACK válido. **Criterio humano:** documentar una dependencia pendiente es más correcto que implementar una ruta supuesta que falla silenciosamente.

### Ficha de auditoría humana

**Concepto:** Confirmación local y entrega remota son hechos distintos.

**Aplicación en Kawsay:** Recepción conserva avisos pendientes y reintenta.

**Criterio humano:** No convertir 401 o error externo en éxito.

**Evidencia y alcance:** Notificaciones y pruebas históricas.

**Fallo, mitigación o pendiente:** El callback de check-out sigue sin especificación confirmada.

**Conclusión:** No inventar rutas para completar el flujo.


---

## Folio 32 — Stock, outbox, ACK y reintentos

**Bloque:** Semana 10 — Observabilidad, fallos y rendimiento.

El stock cambia al reservar, cancelar, bloquear o modificar inventario. Una estancia de dos noches exige actualizaciones por cada fecha afectada. El outbox persiste el evento junto con la decisión local para evitar perderlo entre una transacción y un envío de red. Un trabajador entrega por REST y RabbitMQ, conserva confirmaciones y reintenta fallos.

RabbitMQ utiliza exchange durable, mensajes persistentes, publicación mandatory y confirm channel. El código trata publicaciones devueltas o sin confirmación como fallo. Eso reduce pérdidas, pero no crea una garantía universal de exactly-once. El consumidor necesita deduplicación o manejo de versiones para tolerar entregas repetidas. La confirmación del broker tampoco certifica que el usuario final ya ve el dato.

```text
Transacción → outbox → trabajador ─→ REST: ACK
                         └────────→ RabbitMQ: publisher confirm
                fallo → conservar pendiente → reintentar
```

El historial registra un 503 del endpoint central de stock. La mitigación fue conservar eventos y mostrar degradación en health, no marcar éxito falso. El ritmo de reintento tiene espera creciente limitada; se bloquea el avance por clave cuando hay un evento anterior pendiente, para reducir desorden de versiones.

**Criterio humano:** preguntar siempre qué confirma cada ACK. **Evidencia:** C, `worker.cjs`, `ms_inventory.cjs`; H, fallos externos documentados. **Actividad:** seguir un evento ficticio con ID, fecha, versión y estado REST/AMQP, sin claves ni datos personales. Explicar qué ocurre si el proceso muere después del envío pero antes de guardar el ACK.

### Ficha de auditoría humana

**Concepto:** Outbox hace durable la intención de comunicar.

**Aplicación en Kawsay:** Stock se entrega por noche mediante REST y RabbitMQ.

**Criterio humano:** Distinguir ACK del broker de procesamiento final.

**Evidencia y alcance:** Worker y registros de entregas.

**Fallo, mitigación o pendiente:** 503 o pérdida de ACK exige reintento tolerante a duplicados.

**Conclusión:** No prometer exactly-once universal.


---

## Folio 33 — Migración regional y conservación de datos

**Bloque:** Semana 10 — Observabilidad, fallos y rendimiento.

La migración de dominio tuvo que conservar alojamientos, huéspedes, reservas, claves de idempotencia, outboxes y notificaciones. Copiar únicamente tablas visibles de catálogo habría destruido continuidad operacional. Los identificadores no debían regenerarse, porque Booking y los servicios conservan referencias a ellos. Las claves digitales debían permanecer cifradas con la clave adecuada.

La primera conexión con el proyecto distante de Supabase mostró una compra de aproximadamente 14,7 segundos según el registro histórico. Se trasladaron los esquemas a São Paulo para acercarlos a Azure Brasil Sur y se ajustaron consultas y conexiones. Hay mediciones posteriores inferiores a tres segundos, pero no una garantía absoluta para cualquier red o arranque frío.

**Principio de corte:** después de aceptar nuevas operaciones en Supabase, una copia antigua de Azure no es un respaldo que pueda activarse sin reconciliación. Hacerlo perdería reservas posteriores. Una reversión de configuración no equivale a una migración inversa de datos. La auditoría distingue respaldo histórico, fuente activa y copia de consulta.

También se revisó el `search_path` con roles dedicados y transacciones. En poolers, confiar solo en un estado de sesión anterior puede llevar a consultas en otro esquema. La implementación fija contexto y permisos; el mínimo privilegio sigue siendo necesario aunque dos esquemas compartan servidor.

**Evidencia:** C, scripts de migración y `shared.cjs`; H, `docs/datos-supabase.md`. **Actividad:** diagrama origen → validación → corte → destino, con una línea que prohíba volver a una copia obsoleta. **Criterio humano:** conservar y comparar datos antes de reabrir escritores; esta auditoría no repite la migración.

### Ficha de auditoría humana

**Concepto:** La migración debe conservar continuidad e identificadores.

**Aplicación en Kawsay:** Los esquemas regionales acercan datos a Azure Brasil.

**Criterio humano:** No reactivar copias antiguas con nuevas reservas pendientes.

**Evidencia y alcance:** Scripts y registros históricos de migración.

**Fallo, mitigación o pendiente:** Latencia distante motivó traslado; arranque frío sigue siendo riesgo.

**Conclusión:** Un rollback de URL no migra datos nuevos.


---

## Folio 34 — logs, métricas, trazas y OpenTelemetry

**Bloque:** Semana 10 — Observabilidad, fallos y rendimiento.

Los logs registran hechos; las métricas resumen magnitudes a lo largo del tiempo; las trazas relacionan pasos de una solicitud entre componentes. Monitorear un health responde si algo parece disponible; observar un sistema exige investigar por qué falló o se volvió lento. Un identificador de correlación ayuda a seguir eventos, pero no equivale a una traza distribuida con spans.

El proyecto propaga `X-Correlation-ID`, conserva correlación en eventos y dispone de health agregado y estados de entrega. No se encontraron SDK e instrumentación OpenTelemetry, exportadores, `tracing.ts`, un backend Jaeger, ELK o paneles Prometheus/Grafana que acrediten el conjunto del temario. No se afirma que un log de consola sea un sistema centralizado de logs estructurados completo.

**Diseño propuesto, no implementado:** un trace contiene spans del gateway, órdenes, precios, inventario y base. SpanKind distingue SERVER, CLIENT, PRODUCER y CONSUMER, entre otros. Las convenciones semánticas normalizan atributos; no deben incluir cédulas, tokens ni payloads completos con datos personales. La propagación W3C de contexto necesitaría instrumentación coherente con las comunicaciones reales.

Head-based sampling decide al inicio; tail-based decide después de observar el conjunto y puede priorizar errores o lentitud, con más complejidad operativa. Ninguna estrategia se acredita como activa hoy.

**Evidencia:** C, router, RPC y tablas de eventos; P, OpenTelemetry y observabilidad central. **Actividad:** dibujar cinco barras temporales de spans y señalar un cuello de botella ficticio. Escribir «ejemplo de diseño» para no presentarlo como una captura real de Jaeger.

### Ficha de auditoría humana

**Concepto:** Logs, métricas y trazas son señales complementarias.

**Aplicación en Kawsay:** Hay correlación y health; no plataforma OTel acreditada.

**Criterio humano:** No equiparar correlation-id con traza distribuida completa.

**Evidencia y alcance:** Routers, eventos y diseño de observabilidad.

**Fallo, mitigación o pendiente:** Falta instrumentación y backend de trazas.

**Conclusión:** Separar diseño propuesto de capacidad desplegada.


---

## Folio 35 — Latencia, SLI, SLO y reconstrucción de incidentes

**Bloque:** Semana 10 — Observabilidad, fallos y rendimiento.

Un SLI es una medida definida, como proporción de reservas válidas respondidas en menos de tres segundos. Un SLO es el objetivo fijado para esa medida en una ventana. Throughput expresa operaciones por unidad de tiempo; latencia mide demora. Los percentiles distinguen comportamiento típico de colas lentas. Una compra de 998 ms no certifica el percentil 99 ni ausencia de arranques fríos.

El error budget representa el margen de incumplimiento permitido por un SLO. Las alertas por burn rate observan la velocidad con que se consume ese margen. Apdex clasifica experiencias según un umbral de satisfacción. Son temas del curso que requieren series temporales y definiciones para aplicarse: el proyecto no acredita dashboards o alertas de ese tipo.

**Incidente reconstruido con alcance histórico:** compra lenta después de usar una base lejana. Hipótesis: red y múltiples consultas; evidencia: medición aproximada de 14,7 s; mitigación: región São Paulo, consultas agrupadas y conexiones; validación: mediciones puntuales mejores. Limitación: otras muestras y escala cero pueden superar el objetivo. No convertir la hipótesis en prueba de causalidad exclusiva.

Otro caso es un 503 de Booking al recibir stock. El hilo de correlación y outbox permite distinguir reserva local válida de entrega externa pendiente. Sin trazas completas, la reconstrucción combina registros y estados, con incertidumbre explícita.

**Actividad:** escribir una ficha con síntoma, impacto, hipótesis, evidencia, mitigación y riesgo residual. **Criterio humano:** ampliar un timeout no reduce el tiempo real ni demuestra cumplimiento del contrato. **Evidencia:** H, documentos regionales y pruebas históricas; P, medición sostenida de SLO.

### Ficha de auditoría humana

**Concepto:** SLI mide; SLO fija objetivo y ventana.

**Aplicación en Kawsay:** Existen mediciones históricas puntuales.

**Criterio humano:** No convertir una muestra rápida en garantía.

**Evidencia y alcance:** Informes de latencia y fallos externos.

**Fallo, mitigación o pendiente:** Escala cero puede superar el objetivo contractual.

**Conclusión:** Medir percentiles y presupuesto de error antes de certificar.


# Semana 11 — Seguridad y dictamen humano

Se contrasta seguridad con casos concretos de recepción y limpieza, autenticación, roles, criptografía y colas. El cierre registra límites y prioridades; no certifica WAF, mTLS ni todas las tecnologías del temario como implementadas.

## Folio 36 — Check-in presencial y modo de pruebas

**Bloque:** Semana 11 — Seguridad y dictamen humano.

El check-in presencial confirma la llegada física, no solo la existencia de una reserva. El modal muestra titular y documento, fechas y datos de estancia; exige que el recepcionista confirme la verificación física. El backend comprueba el documento contra la orden, el número real de huéspedes, la autorización, el estado confirmado y que las habitaciones asignadas estén preparadas.

```text
Recepción → verificar documento → validar estado y unidades
      → ocupar habitaciones → guardar llegada
      → notificación durable → Booking confirma o queda pendiente
```

La política habitual considera 14:00 de Guayaquil y la fecha de estancia. El 13 de noviembre se autorizó un modo de pruebas: `RECEPTION_TEST_MODE=true` omite únicamente las restricciones temporales para llegada presencial con rol ADMIN o RECEPCION. No permite al cliente ni al rol SERVICE el mismo atajo. Tampoco convierte una habitación sucia en lista ni permite hacer check-in de una reserva cancelada.

**Riesgo aceptado:** confirmar en este modo modifica el estado real y puede notificar a Booking. No es una simulación visual. Por eso la auditoría actual no presiona el botón para demostrarlo. El retorno al horario normal requiere desactivar la bandera en las configuraciones correspondientes; se registra como tarea de cierre antes de operación ordinaria.

**Evidencia:** C, `ms_reception.cjs`, `reception-time.cjs`, `ReceptionDialog.jsx`; H, pruebas de la bandera. **Actividad:** tabla «control temporal omitido» frente a «identidad, rol, aforo, estado y limpieza conservados». **Criterio humano:** una excepción de pruebas debe ser explícita y reversible, nunca una eliminación indiscriminada de validaciones.

### Ficha de auditoría humana

**Concepto:** Llegada presencial exige identidad, estado y preparación.

**Aplicación en Kawsay:** Un modo autorizado omite solo restricciones temporales.

**Criterio humano:** Tratar la confirmación como operación real.

**Evidencia y alcance:** Recepción, validación temporal y modal.

**Fallo, mitigación o pendiente:** La bandera de pruebas no elimina aforo ni limpieza.

**Conclusión:** Restaurar horario normal antes de operación ordinaria.


---

## Folio 37 — Check-out, limpieza e inventario operativo

**Bloque:** Semana 11 — Seguridad y dictamen humano.

El check-out registra devolución de acceso, consumos aplicables y salida. La validación debe ocurrir antes de alterar estados: un importe negativo o una confirmación de llaves ausente no debe liberar la habitación. Los consumos son registros de liquidación del prototipo; no acreditan un cobro bancario real.

La unidad pasa de ocupada a preparación. El servicio de limpieza crea una tarea durable y administra el estado físico. Mientras la habitación está sucia, su bloqueo operativo afecta la disponibilidad correspondiente. Completar la tarea registra los hitos implementados y restaura READY. El código actual completa limpieza, desinfección e inspección en una operación; no se debe describir una cadena de aprobaciones independientes por tres empleados si no existe.

```text
READY → check-in → OCCUPIED → check-out → DIRTY / tarea pendiente
  ↑                                                  │
  └──────── completar preparación e inspección ───────┘
```

Una salida anticipada libera las noches futuras según la fecha efectiva, conservando la historia y el importe acordado. Sin embargo, liberar noches no significa que pueda entregarse una habitación aún sucia. La mitigación del doble descuento distingue uso nocturno y bloqueo operativo: no restar dos veces por una misma condición.

**Criterio humano:** estado comercial y estado físico deben explicarse por separado. **Evidencia:** C, `ms_housekeeping.cjs`, `ms_reception.cjs`, `ms_inventory.cjs`; H, pruebas de salida anticipada y limpieza. **Actividad:** dibujar una tabla antes de salida, después de salida y después de limpieza, anotando estado de reserva, uso nocturno y disponibilidad vendible.

### Ficha de auditoría humana

**Concepto:** Estado físico y cupo comercial deben coordinarse.

**Aplicación en Kawsay:** Check-out genera preparación y limpieza restaura READY.

**Criterio humano:** Validar consumos y devolución antes de cambiar estado.

**Evidencia y alcance:** Recepción, housekeeping e inventario.

**Fallo, mitigación o pendiente:** Una unidad sucia no se entrega por liberar sus noches.

**Conclusión:** No atribuir tres aprobaciones independientes a una operación única.


---

## Folio 38 — OAuth2, JWT, scopes y autorización

**Bloque:** Semana 11 — Seguridad y dictamen humano.

OAuth2 Client Credentials permite autenticar un cliente de servicio. El gateway valida credenciales, emite un JWT con duración y scopes y verifica algoritmo, emisor y audiencia. La API Key transitoria del nodo tiene otro papel. Un JWT firmado no está necesariamente cifrado: su contenido puede leerse, por lo que no debe transportar secretos. HMAC utiliza una clave compartida para firmar/verificar; RSA utiliza un par asimétrico con responsabilidades diferentes.

La identidad web del BFF distingue administrador y cliente. RBAC concede acciones por rol; reglas de propiedad de la reserva añaden restricciones basadas en atributos o contexto. No se acredita un motor ABAC general por contar con comprobaciones puntuales de correo o propietario. Tampoco se debe atribuir toda la autorización a guards y decoradores de NestJS cuando el runtime real aplica parte de ella en routers y módulos Express.

**Caso negativo:** un cliente autenticado intenta ver la reserva de otra persona o administrar alojamientos. Debe ser rechazado aunque posea una sesión válida. Autenticación responde quién es; autorización decide qué puede hacer. Las pruebas históricas incluyen manipulación de tokens y aislamiento de reservas por identidad.

**Criterio humano:** aplicar mínimo privilegio y revisar que una clave de servicio no suplante la verificación presencial de un huésped. El atajo temporal de check-in no se concede al rol SERVICE. **Evidencia:** C, `gateway.cjs`, `jwt-auth.ts`, BFF y pruebas de seguridad. **Actividad:** tabla actor–credencial–scope–recurso permitido–recurso denegado. No escribir valores reales de tokens ni de claves en el cuaderno.

### Ficha de auditoría humana

**Concepto:** Autenticar no equivale a autorizar.

**Aplicación en Kawsay:** JWT, scopes, roles y propiedad limitan operaciones.

**Criterio humano:** Comprobar acceso a recurso y no solo sesión válida.

**Evidencia y alcance:** Gateway, BFF y pruebas de seguridad.

**Fallo, mitigación o pendiente:** Un usuario puede tener token e intentar reserva ajena.

**Conclusión:** Aplicar mínimo privilegio sin afirmar ABAC general.


---

## Folio 39 — TLS, criptografía, WAF, colas y OWASP

**Bloque:** Semana 11 — Seguridad y dictamen humano.

HTTPS protege el transporte y depende de validar certificados y cadena de confianza. AMQPS aplica TLS al broker. El trabajador exige HTTPS y AMQPS en producción en los caminos inspeccionados. Eso no equivale a mTLS entre servicios: en mTLS ambos extremos presentan y verifican certificados. No se acredita mTLS ni WAF configurado en los recursos actuales.

Cifrar permite recuperar datos con una clave; hashing deriva una huella no reversible en su uso previsto. Las contraseñas usan sal y derivación; las claves digitales se guardan cifradas mediante AES-GCM en recepción. Firmas HMAC identifican determinadas comunicaciones del BFF. La gestión y rotación de secretos siguen siendo obligaciones de operación: no se certifica una rotación automática completa.

**OWASP aplicado:** controlar acceso a objetos evita leer reservas ajenas; limitar funciones evita que un cliente administre; validar propiedades reduce asignación masiva; limitar solicitudes reduce abuso; restringir destinos y validar URLs reduce riesgos de solicitudes externas; ocultar errores internos evita revelar detalles. No se afirma cumplimiento integral del Top 10 sin una evaluación específica. La clave interna compartida y health accesible son riesgos que deben describirse con su alcance real.

**Colas:** proteger credenciales, TLS, permisos de vhost y destinos; no asumir que todos esos ACL fueron auditados en CloudAMQP solo porque la URL conecta. La persistencia y confirms son controles de entrega, no permisos de negocio.

**Evidencia:** C, runtime y pruebas; P, WAF, mTLS, rotación y revisión de ACL externos. **Actividad:** dibujar una llave para cifrado y una huella para hashing. Explicar qué se filtra si se publica `.env`, sin copiar su contenido.

### Ficha de auditoría humana

**Concepto:** Transporte seguro, firma, cifrado y hash son distintos.

**Aplicación en Kawsay:** HTTPS, AMQPS, HMAC y cifrado protegen caminos concretos.

**Criterio humano:** No divulgar secretos ni exagerar controles.

**Evidencia y alcance:** Runtime y pruebas; WAF/mTLS no acreditados.

**Fallo, mitigación o pendiente:** ACL externos y rotación completa requieren revisión.

**Conclusión:** TLS no sustituye autorización ni reglas comerciales.


---

## Folio 40 — Dictamen, matriz de cierre y defensa personal

**Bloque:** Semana 11 — Seguridad y dictamen humano.

La auditoría concluye que el sistema posee una implementación funcional amplia de Alojamientos: contratos REST, validación, gateway y BFF propios, servicios separados, persistencia por esquema, clientes, reservas, cancelación, recepción, limpieza, cotización y sincronización durable de stock. Existen pruebas y antecedentes de verificación, con límites de entorno y fecha. No se certifica disponibilidad actual de Azure ni cumplimiento absoluto de todos los tiempos sin nuevas mediciones autorizadas.

El temario está cubierto en este cuaderno como aprendizaje y contraste, pero no todas sus tecnologías están implementadas. Permanecen sin evidencia operativa suficiente Schema Registry, Kafka/Avro, gRPC de Alojamientos, GraphQL de Alojamientos, Kong, Service Mesh, Pact Broker, compatibilidad histórica en CI, mutation testing, OpenTelemetry, Jaeger/ELK/Grafana, alertas de SLO, mTLS y WAF. No deben marcarse como terminados para completar una rúbrica.

**Prioridades propuestas, sin ejecutarlas:** primero conservar seguridad y reversibilidad del modo de pruebas; después acordar callback de check-out y criterios de rendimiento con escala cero; integrar pruebas de microservicios y compatibilidad al CI; añadir observabilidad con protección de datos; evaluar herramientas adicionales solo si la rúbrica o el negocio las necesitan. Retirar recursos antiguos requiere coordinar el endpoint de Booking y evitar pérdida de continuidad.

**Declaración humana para completar:** «Comprendí los límites de esta auditoría, revisé las evidencias indicadas y puedo explicar las decisiones que acepté. El apoyo de IA no reemplaza mi responsabilidad. Mis correcciones personales y preguntas pendientes son: ______». Firma y fecha se completan únicamente después de esa revisión.

**Defensa oral:** explicar una reserva de dos habitaciones y dos noches; un reintento idempotente; una cancelación repetida; una llegada con identidad real; una habitación sucia; y un evento externo pendiente. La respuesta correcta distingue siempre hecho, hipótesis, resultado histórico y propuesta.

### Ficha de auditoría humana

**Concepto:** El dictamen debe responder criterios con límites explícitos.

**Aplicación en Kawsay:** Kawsay tiene integración amplia y pendientes concretos.

**Criterio humano:** Firmar solo después de comprender y revisar.

**Evidencia y alcance:** Matriz final y fuentes del cuaderno.

**Fallo, mitigación o pendiente:** No marcar todo el temario como implementado.

**Conclusión:** Conservar incertidumbres y priorizar mejoras autorizadas.

# Anexo A — Matriz resumida de criterios del temario

| Bloque académico | Evidencia localizada | Dictamen y límite |
|---|---|---|
| Contrato REST/OpenAPI | YAML canónico, router y AJV | Implementado en el flujo inspeccionado; no certifica todos los endpoints sin pruebas |
| Contrato gRPC/Protobuf | Archivos proto y laboratorio | Contrato presente; listener operativo del hotel no acreditado |
| Schema-first/code-first | Contrato externo y Swagger del backend | Ambos enfoques estudiados; no confundir versiones ni capas |
| Tipado fuerte/débil | TypeScript y runtime JavaScript | Tipos estáticos no sustituyen validación de JSON en ejecución |
| JSON Schema/composición | allOf, oneOf, resolución y AJV | Evidencia de uso; anyOf/not se explican como teoría, no cobertura universal |
| Avro/Kafka | Temario | Sin evidencia de implementación productiva |
| Registry y compatibilidad transitiva | Contratos versionados en Git | Git no equivale a Registry; automatización pendiente |
| SemVer y rutas | Versión 2.2.0 y /api/v2 | No son la versión del formato OpenAPI ni la etiqueta Docker |
| Gate de breaking changes | CI y pruebas del contrato actual | Comparación entre versiones pendiente |
| Gateway/proxy/BFF/Aggregator | gateway.cjs y azure-web.ts | Implementación propia, no Kong/Apigee |
| Caché | Health y geocodificación | No afirmar caché general de órdenes |
| Kong/Nginx/Apigee | Práctica Kong | Herramientas comparadas; despliegue no acreditado |
| Mesh/sidecar/Envoy | Temario | No acreditados en el runtime |
| Rate limiting | Router canónico | Contador local, no cuota distribuida global |
| Canary | Temario | No acreditado |
| Unidades/integración/E2E | Vitest, scripts Node y Playwright | Hay suites; no todas se ejecutaron en esta auditoría |
| Jest/xUnit/JUnit/pytest | Temario | Alternativas, no todas implementadas |
| TDD/snapshots/cobertura | Pruebas existentes | No se acredita cronología TDD ni porcentaje de cobertura nuevo |
| Pact/Postman/Newman | Temario | No confundir validación AJV con Pact completo |
| Pact Broker/can-i-deploy | Temario | Pendiente |
| Mocks y dobles | Servidores HTTP de prueba, PGlite y confirms dobles | No prueban por sí solos infraestructura externa real |
| CI/CD | GitHub Actions y scripts de publicación | CI parcial respecto a la integración de todos los servicios; CD no totalmente automatizado |
| Mutation testing | Temario | No acreditado |
| Logs/métricas/trazas | Correlación, health y eventos | Observabilidad básica; faltan plataforma y trazas completas |
| OpenTelemetry/SpanKind/sampling | Temario | Diseño explicado, instrumentación no acreditada |
| Jaeger/ELK/Grafana/Prometheus | Temario | No acreditados |
| Latencia/throughput/SLI/SLO | Mediciones históricas y criterios | No hay garantía sostenida ni alertas burn-rate acreditadas |
| OAuth2/JWT/scopes | Gateway y pruebas de seguridad | Client Credentials y validaciones presentes |
| RBAC/atributos | Roles, scopes y propiedad de reservas | No afirmar motor ABAC completo |
| TLS/mTLS/WAF | HTTPS/AMQPS y controles de aplicación | TLS presente en diseño/código; mTLS y WAF no acreditados |
| Criptografía/rotación | Hash con sal, HMAC y AES-GCM | No certifica rotación automática completa |
| Colas/auditoría/OWASP | Worker, outbox y correlación | Controles concretos; evaluación integral y ACL externos pendientes |

# Anexo B — Casos de prueba propuestos para el cuaderno

Estos casos se documentan sin ejecutarlos en producción durante la auditoría. Los datos de personas deben ser ficticios y válidos para el entorno aislado. «Esperado» no significa «observado hoy».

| ID | Preparación y entrada | Resultado esperado | Invariante |
|---|---|---|---|
| A01 | Buscar ciudad y fechas conocidas | Solo propiedades elegibles | Filtros coherentes |
| A02 | Dos habitaciones × dos noches × USD50, Booking | USD200, sin impuestos locales añadidos al canal | Precio por canal |
| A03 | Cotización vencida | Rechazo previsto, no compra con importe alterado | Precio acordado |
| A04 | Repetir compra con misma clave y cuerpo | Misma orden y replay | No duplicación |
| A05 | Reutilizar clave con distinto cuerpo | Rechazo | Integridad de idempotencia |
| A06 | Dos compras concurrentes por último cupo | Una confirmada | No sobreventa |
| A07 | Cancelar por UUID y luego código conocido | Misma cancelación y reembolso | No doble devolución |
| A08 | Cancelar tras check-in | 409 INVALID_STATE_TRANSITION | Estados válidos |
| A09 | Alta concurrente de un huésped | Una ficha y client_id estable | Identidad única |
| A10 | Correo y documento de fichas distintas | Conflicto | No mezclar personas |
| A11 | Check-in con documento incorrecto | Rechazo | Identidad |
| A12 | Check-in futuro en modo normal | Restricción temporal | Política ordinaria |
| A13 | Check-in futuro presencial ADMIN en modo de pruebas | Supera control temporal si el resto es válido | Excepción acotada |
| A14 | SERVICE pretende usar atajo temporal | No omite horario | Menor privilegio |
| A15 | Check-in con habitación DIRTY | Conflicto | Preparación física |
| A16 | Check-out sin confirmar llaves | Rechazo antes de alterar estado | Salida validada |
| A17 | Completar limpieza repetida | READY, sin duplicar efectos | Idempotencia operativa |
| A18 | Booking devuelve 503 al stock | Evento pendiente y reintento | No perder mensajes |
| A19 | Broker devuelve publicación sin ruta | No considerar entrega confirmada | ACK correcto |
| A20 | Cliente consulta orden de otro correo | Denegación | Propiedad de datos |
| A21 | JWT vencido o manipulado | Rechazo | Autenticidad |
| A22 | Reabrir mapa en diálogo móvil | Teselas cubren contenedor | Presentación |
| A23 | Reducir capacidad con unidades reservadas | Preservar comprometidas o rechazar | Continuidad |
| A24 | Reiniciar órdenes tras decisión durable | Resultado recuperable | Resiliencia |

# Anexo C — Registro de fallos y mitigaciones del historial

| Situación | Análisis y decisión registrada | Riesgo residual / honestidad |
|---|---|---|
| Confusión v1/v2 y varios contratos | Separar API propia, contrato canónico y URL externa confirmada | No deducir ruta por nombre del reto |
| Clientes no visibles | Localizar esquema ms_clients y diferenciar cuentas | No publicar fichas personales |
| Reserva no aparecía en la web | Conectar BFF a servicios integrados | Comparar identificadores recibidos, no inventarlos |
| Paginación inválida en recepción | Revisar valores frente a límites del contrato | No afirmar diagnóstico exacto sin el cambio y evidencia correspondiente |
| Check-in no habilitado | Respetar horario; después excepción de pruebas autorizada | Desactivar la excepción para operación normal |
| Callback check-in con clave incorrecta | Conservar pendiente y reintentar | No convertir 401 en DELIVERED |
| Check-out externo sin contrato | Mantener operación local y pedir especificación | Pendiente externo, no ruta inventada |
| Unidad sucia vendible en noches futuras | Bloqueo operativo hasta preparación | Coordinar con asignaciones sin doble descuento |
| Capacidad no editable con reservas | Retirar solo unidades libres; preservar compromisos | No sobrescribir capacidad físicamente ocupada |
| Alojamiento no aparece en Booking | Igualar ciudad, fechas, unidades y aforo; examinar API | Visualización central fuera de control local |
| Importe 50 frente a cargos añadidos | Política explícita por canal, sin cambiar historia | Excepción fiscal; cargos centrales no certificados |
| Base distante y compra lenta | Región cercana, consultas y pool | Cold start y red aún afectan al SLO |
| Mapa gris | invalidar tamaño al montar/reabrir/redimensionar | Dependencia externa de teselas |
| Repositorio privado inaccesible | Confirmación de repositorio y PAT para pull de Azure | No divulgar token ni confundir Desktop con Azure |
| FQDN interno supuesto incorrecto | Usar FQDN devuelto por Azure | Aislamiento estricto no demostrado por etiqueta internal |
| Jobs no admitidos por entorno | Programación compatible mediante Logic Apps | Tiene coste y no sustituye garantía de entrega instantánea |
| Broker/REST fuera de servicio | Outbox, versiones, reintentos y degradación | Consistencia eventual, no éxito inmediato |
| Código y documentos antiguos divergen | Inventario basado en runtime y acuerdos posteriores | Revisar documentación antes de defender |

# Anexo D — Plantilla de criterio humano y prompt responsable

**Ficha para cada cambio:** necesidad del usuario; regla contractual; entradas y salidas; datos que deben conservarse; riesgos; alternativa rechazada; propuesta de IA; revisión humana; prueba positiva; prueba negativa; resultado observado con fecha y entorno; decisión; reversión; incertidumbres. No llenar automáticamente «aprobado» sin comprobar.

**Prompt de análisis:** «Actúa como revisor. Compara esta operación con el contrato adjunto y el código existente. No modifiques archivos ni ejecutes mutaciones. Separa evidencia, inferencias y pendientes. Identifica invariantes y efectos externos. No inventes rutas, clientes ni resultados».

**Prompt de implementación para una tarea futura autorizada:** «Implementa solo el cambio acordado en el propietario correcto. Conserva IDs, reservas, esquemas públicos y comportamiento no relacionado. Explica las excepciones. Prueba en aislamiento los casos positivos, negativos, concurrencia y recuperación relevantes. No publiques ni ejecutes transacciones reales salvo autorización aplicable». Este prompt es una propuesta didáctica, no una orden de ejecución en la auditoría.

**Preguntas de revisión:** ¿la solución procede del requisito o de una suposición? ¿qué consumidor puede romperse? ¿qué dato se modifica? ¿se puede repetir la operación? ¿qué pasa si una respuesta se pierde? ¿cómo se demuestra autorización? ¿cómo se revierte sin perder nuevas reservas? ¿qué todavía no sé?

# Anexo E — Índice de fuentes para localizar evidencias

Material académico: `TEMAS RETO 2 INTEGRACION DE SISTEMAS.docx` (semanas 7–11); `practica semana 1 (1).html`; `practica semana 2 (1).html`; `web-practica (4).html` (semana 3); `web-practica-v2 (1).html` (semana 4); `web-practica (5).html` (semana 5); `web-practica (1).html` (semana 6); `web-practica (2).html` (semana 7); `web-practica (3).html` (semana 8).

Código central: `src/modules/alojamientos/canonical-contract.ts`, `canonical-router.ts`, `azure-web.ts`; `microservices/runtime/main.cjs`, `gateway.cjs`, `shared.cjs`, `ms_catalog.cjs`, `ms_rooms.cjs`, `ms_inventory.cjs`, `ms_orders.cjs`, `ms_clients.cjs`, `ms_pricing.cjs`, `ms_reception.cjs`, `ms_housekeeping.cjs`, `worker.cjs`, `checkin-notifications.cjs`, `reception-time.cjs`, `hotel-provisioning.cjs`, `geocoding.cjs`.

Frontend: `frontend/src/erp/ReceptionDialog.jsx`, `erp/Integration.jsx`, `erp/Rooms.jsx`, `erp/Management.jsx`, `Orders.jsx`, `StayDialogs.jsx`, `ReservationDetails.jsx`, `AddressMap.jsx`, `StayMap.jsx`, `MapViewport.jsx`.

Pruebas: `test/microservices.cjs`, `test/canonical-integration.cjs`, `test/checkin-notifications.cjs`, `test/reception-time.cjs`, `test/pricing-channel.cjs`, `test/catalog-amenities.cjs`, `test/containerapps.cjs`, `test/gateway-health-cache.cjs`, `test/unit/security.test.js`, `test/unit/contract.test.js`, `test/unit/reception.test.jsx`, scripts de verificación del navegador. Su presencia no acredita una ejecución nueva durante esta auditoría.

Operación e historia: `docs/datos-supabase.md`, `docs/migracion-containerapps-dockerhub.md`, `docs/precios-booking-base.md`, `docs/checkin-modo-pruebas.md`, `docs/comparacion-mejoras-integracion.md`, `docs/cancelaciones-y-capacidad.md`, `docs/mapa-direcciones.md`, `docs/booking-clientes-checkin-v2.md`, `.github/workflows/ci.yml`, scripts de despliegue. Los documentos históricos pueden describir versiones anteriores; contrastar fecha y alcance.

**Límite final:** este cuaderno no contiene una certificación de cumplimiento total, una auditoría financiera, una evaluación legal tributaria ni un pentest. Es una revisión explicativa del proyecto y de la intervención humana sobre código asistido por IA. No se modificó la aplicación para producirlo.
