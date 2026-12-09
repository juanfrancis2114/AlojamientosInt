# Gateway de Kawsay Estancias

[Volver a la arquitectura](README.md) · [BFF](bff.md) · [Bus de eventos](bus-de-eventos.md)

El **gateway** es la entrada HTTP a los microservicios de Kawsay. Recibe llamadas de Booking, del BFF y las lecturas públicas de catálogo de la app. Ejecuta autenticación, comprobación de permisos, contexto de correlación y distribución de operaciones bajo `/api/v2`.

## Recorrido de los comandos

```mermaid
flowchart TD
    B[Booking] --> G[Gateway de Kawsay]
    F[BFF de Vercel] --> G
    A[App móvil con lecturas públicas] --> G
    G --> R[Ruta y autorización según operación]
    R --> C[Catálogo y habitaciones]
    R --> P[Precios e inventario]
    R --> O[Órdenes y clientes]
    R --> L[Recepción y limpieza]
```

Los grupos inferiores reúnen ocho servicios para facilitar la lectura. No significan cuatro contenedores ni una ejecución secuencial de todos los dominios en cada petición.

## Dónde está cada parte del código

| Parte | Archivo y punto de entrada | Qué mostrar |
|---|---|---|
| Arranque | [main.cjs, línea 12](../../microservices/runtime/main.cjs#L12) | Si el rol es `gateway`, monta el router en `/api/v2`. |
| Implementación | [gateway.cjs](../../microservices/runtime/gateway.cjs) | Fachada que conecta rutas y acciones de dominio. |
| Autenticación | [gateway.cjs, línea 40](../../microservices/runtime/gateway.cjs#L40) | Identidad del BFF, API key o token del gateway. |
| Scopes | [gateway.cjs, línea 69](../../microservices/runtime/gateway.cjs#L69) | Permisos requeridos y error `INSUFFICIENT_SCOPE`. |
| Catálogo | [gateway.cjs, línea 106](../../microservices/runtime/gateway.cjs#L106) | `catalog` y `detail` delegan en `ms_catalog`. |
| Montaje del contrato | [gateway.cjs, línea 306](../../microservices/runtime/gateway.cjs#L306) | Uso del router canónico sobre la fachada. |
| Rutas y validación | [canonical-router.ts, línea 12](../../src/modules/alojamientos/canonical-router.ts#L12) | Métodos, esquemas y respuestas del API. |
| Correlación y canal de precios | [gateway.cjs, línea 309](../../microservices/runtime/gateway.cjs#L309) | Contexto por solicitud y verificación del canal web. |
| Transporte interno | [shared.cjs, línea 253](../../microservices/runtime/shared.cjs#L253) | `rpc` envía HTTP/JSON a `/command`. |
| Protección del comando | [main.cjs, línea 29](../../microservices/runtime/main.cjs#L29) | Verifica `X-Internal-Key` antes de ejecutar acciones. |

## Cómo autentica

El código contempla tres entradas de identidad:

1. Identidad de usuario firmada por el BFF en `X-Web-User-Token`.
2. Clave de integración en `X-API-Key`.
3. Token Bearer emitido para el gateway, validado con su emisor, audiencia y algoritmo.

Después comprueba el scope exigido por la operación. Un JWT de otra aplicación no se vuelve válido para Kawsay por enviarse como Bearer. Algunas rutas, como las lecturas públicas del catálogo, no requieren esos permisos; las acciones protegidas sí los verifican.

Entre servicios se utiliza `X-Internal-Key`, una credencial distinta de la sesión del usuario. Los comandos HTTPS comprueban esa clave con comparación de tiempo constante.

## Qué significa RPC en este código

La función `rpc(service, action, input, context)` busca la URL del servicio y envía un `POST /command` con JSON y la clave interna. El servicio ejecuta la acción y devuelve el resultado o un error previsto. El transporte actual es HTTP/JSON; el nombre RPC no demuestra que exista gRPC desplegado.

Las comunicaciones actuales de Azure Express utilizan las URL HTTPS asignadas por Azure. La autenticación de comandos sigue activa aunque la entrada HTTPS sea accesible desde la red pública.

## Qué no decide el gateway

El gateway no sustituye la persistencia ni se convierte en dueño del inventario. Órdenes coordina la Saga; Inventario conserva cupos; Precios calcula cotizaciones; Recepción y Limpieza protegen sus estados operativos.

## Cómo explicar un error

| Respuesta | Qué revisar |
|---|---|
| `401` | Credencial ausente, inválida o identidad no aceptada. |
| `403` | Permiso insuficiente; también puede proceder de infraestructura externa, por lo que hay que leer el cuerpo y el origen. |
| `409` | Conflicto del negocio, idempotencia o transición de estado según la ruta. |
| `503` | Servicio o dependencia no disponible según el error. |
| Timeout en Booking | URL usada, duración, arranque desde cero y presupuesto de espera del consumidor. |

El endpoint general de health consulta dependencias; `/health` del proceso no equivale a una compra completa. La correlación permite relacionar solicitudes y eventos sin exponer datos personales.

## Cómo explicarlo al abrir el código

> Muestro el arranque en `main.cjs`, la autenticación en `gateway.cjs` y una delegación como `catalog`. Después abro `shared.cjs` para enseñar que el comando viaja por HTTPS al servicio y regreso a `main.cjs` para mostrar la comprobación de la clave interna.
