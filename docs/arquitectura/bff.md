# BFF de Kawsay Estancias

[Volver a la arquitectura](README.md) · [Gateway](gateway.md) · [Bus de eventos](bus-de-eventos.md)

**BFF** significa *Backend for Frontend*: el servidor que adapta el backend a las necesidades de la interfaz. En Kawsay está en la aplicación NestJS desplegada en Vercel y expone `/api/v2/web`. Lo utilizan la web y las operaciones de cliente de la app MAUI.

## Recorrido de una solicitud

```mermaid
sequenceDiagram
    participant U as Web o app MAUI
    participant B as BFF en Vercel
    participant I as Identidad de Kawsay
    participant G as Gateway en Azure
    participant S as Servicio de dominio
    U->>B: Solicitud del cliente
    opt Ruta protegida
        B->>I: Validar sesión y rol
        I-->>B: Usuario autorizado o rechazo
    end
    B->>G: Solicitud adaptada y credenciales de servidor
    G->>S: Comando de dominio
    S-->>G: Resultado
    G-->>B: Respuesta del dominio
    B-->>U: Respuesta adaptada a la interfaz
```

El diagrama representa el camino exitoso; si la sesión o el permiso no son válidos, la solicitud protegida se rechaza. Las lecturas públicas no necesitan una sesión de usuario.

## Qué hace en este proyecto

- Adapta catálogo, disponibilidad y reservas al formato de las interfaces.
- Valida la sesión y exige rol administrativo para las rutas de administración.
- Firma productos y previsualizaciones de compra con vigencia; comprueba que la previsualización pertenezca al usuario.
- Añade al llamar a Azure la API key del servidor, correlación e identidad de usuario firmada cuando corresponde.
- Propaga la clave de idempotencia a las operaciones de reserva.
- Traduce respuestas del dominio y errores para el cliente.

Las claves de integración permanecen en el servidor. El APK y el navegador no deben incluir la API key de Booking ni la clave interna de los microservicios.

## Dónde está cada parte del código

| Parte | Archivo y punto de entrada | Qué mostrar |
|---|---|---|
| Montaje del BFF | [src/main.ts, línea 93](../../src/main.ts#L93) | Registro de `azureWebRouter` bajo `/api/v2/web`. |
| Creación del router | [azure-web.ts, línea 10](../../src/modules/alojamientos/azure-web.ts#L10) | `azureWebRouter(identity)`. |
| Cotizaciones firmadas | [azure-web.ts, línea 20](../../src/modules/alojamientos/azure-web.ts#L20) | Funciones `token` y `decode`, firma y vencimiento. |
| Llamada al gateway | [azure-web.ts, línea 39](../../src/modules/alojamientos/azure-web.ts#L39) | `remote`, URL del servidor y cabeceras. |
| Autorización de rutas | [azure-web.ts, línea 241](../../src/modules/alojamientos/azure-web.ts#L241) | `identity.auth` y distinción de administración. |
| Disponibilidad | [azure-web.ts, línea 359](../../src/modules/alojamientos/azure-web.ts#L359) | Adaptación de fechas, huéspedes y resultado. |
| Previsualización | [azure-web.ts, línea 379](../../src/modules/alojamientos/azure-web.ts#L379) | Producto firmado y `order_preview_id`. |
| Creación de reserva | [azure-web.ts, línea 398](../../src/modules/alojamientos/azure-web.ts#L398) | Validación de propietario y envío de la cotización. |
| Cancelación | [azure-web.ts, línea 426](../../src/modules/alojamientos/azure-web.ts#L426) | Adaptación del cuerpo al contrato de cancelación. |

## Ejemplo de adaptación

El cliente inicia la compra enviando `order_preview_id` y los datos del titular. El BFF recupera la previsualización firmada, comprueba su dueño y construye la solicitud del dominio con la cotización y el total. La interfaz no puede fijar libremente un importe y obligar al servidor a aceptarlo.

En la cancelación, el cliente usa la ruta del BFF `/orders/{id}/cancel`; el BFF construye la llamada a `/alojamientos/orders/{id}/cancel`. El servicio de órdenes conserva la decisión de negocio y el cálculo de reembolso.

## Diferencia con el gateway

| BFF | Gateway |
|---|---|
| Está orientado a las pantallas y a la sesión del usuario. | Es la entrada al dominio y al contrato del socio. |
| Adapta formas y respuestas para web y móvil. | Autentica y dirige las operaciones a los microservicios. |
| Se ejecuta en Vercel. | Se ejecuta en Azure. |

La lógica de inventario, Saga y cancelación sigue en los servicios de dominio. El BFF no reemplaza esas reglas.

## Cómo explicarlo al abrir el código

> Primero muestro `main.ts`, donde se monta el BFF. Después abro `azure-web.ts`: la función `remote` realiza las llamadas al gateway con credenciales del servidor. Finalmente muestro la creación de reservas, donde se verifica una previsualización firmada y se adapta al contrato del dominio.
