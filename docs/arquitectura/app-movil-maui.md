# Migración a la app móvil con .NET MAUI

[Volver a la arquitectura](README.md) · [BFF](bff.md) · [Gateway](gateway.md) · [Bus de eventos](bus-de-eventos.md)

Kawsay incorpora una aplicación móvil de clientes que consume el backend existente. La migración consiste en agregar pantallas y lógica de cliente en C# y XAML, conservar los contratos HTTP y reutilizar los servicios de dominio y sus datos. La app no contiene los microservicios, no se conecta directamente a PostgreSQL y no lleva credenciales de RabbitMQ.

**Entrega actual:** aplicación **1.1**, proyecto `.NET 10`, destino **Android ARM64**, identificador `ec.kawsay.estancias.mobile`. Documentación actualizada el **9 de diciembre de 2026**.

## Qué es MAUI y qué se implementó

**.NET MAUI** significa *Multi-platform App UI*. Es el framework de Microsoft para desarrollar interfaces nativas con C# y XAML compartiendo código entre plataformas. [Descripción oficial](https://learn.microsoft.com/en-US/dotnet/maui/what-is-maui).

En este proyecto:

URL del panel: https://shark.rmq.cloudamqp.com
Usuario: qkvqjvku
Contrasena: ATBxToI1JvR6YbRBIIAnATa5mnjdIqz_

| Elemento | Qué significa | Dónde verlo |
|---|---|---|
| C# | Lenguaje de la lógica, modelos, navegación y llamadas HTTP. | [ApiService.cs](../../SocioMobileApp/Core/ApiService.cs) |
| XAML | Declaración de los controles y su distribución visual. | [CatalogoPage.xaml](../../SocioMobileApp/Views/CatalogoPage.xaml) |
| MAUI | Conecta la aplicación compartida con los controles y servicios de la plataforma. | [MauiProgram.cs](../../SocioMobileApp/MauiProgram.cs) |
| Proyecto de aplicación | Define destino Android, recursos, versión y dependencias. | [SocioMobileApp.csproj](../../SocioMobileApp/SocioMobileApp.csproj) |
| Proyecto Core | Separa modelos y transporte para poder probarlos sin una pantalla Android. | [Kawsay.Mobile.Core.csproj](../../SocioMobileApp/Core/Kawsay.Mobile.Core.csproj) |
| APK | Paquete Android generado al publicar; no es el código fuente. | [Script de publicación](../../SocioMobileApp/tools/mobile.ps1) |

La app utiliza páginas y controles MAUI en XAML: no es una WebView que simplemente abre la página React. Aunque existen carpetas de plantilla para iOS, Windows y MacCatalyst, el proyecto actual tiene `TargetFrameworks=net10.0-android`; eso no acredita una versión publicada para esas otras plataformas. Un APK Android no se instala en iPhone.

## Qué se conservó y qué cambió

| Se conservó | Se añadió o ajustó para el móvil |
|---|---|
| Catálogo, habitaciones y servicios de dominio. | Pantallas nativas de exploración, detalle, cuenta, reservas y comprobante. |
| Datos de alojamientos y reservas en Supabase. | Modelos de cliente para leer los formatos reales del API. |
| Contrato `/api/v2` y puente `/api/v2/web`. | Cliente HTTP con sesión, cancelación y manejo de errores. |
| Reglas de precios, inventario y cancelación en el servidor. | Validación de formularios y presentación del total recibido. |
| Bus de eventos y worker dentro del backend. | Almacenamiento seguro de sesión e intentos de compra. |

La migración posterior de Azure cambió el destino público del gateway, no creó otra base para la app. Se actualizaron `AzureBase` y el APK para consultar el nuevo despliegue. La versión 1.1 reorganizó la interfaz con navegación inferior, fotografías grandes, búsqueda y formularios por secciones.

## Cómo se conecta con el sistema

```mermaid
flowchart TD
    M[App Android MAUI]
    M -->|Catálogo, detalle y habitaciones| G[Gateway Azure /api/v2]
    M -->|Sesión, disponibilidad y reservas| B[BFF Vercel]
    B -->|Llamada de servidor autenticada| G
    G --> D[Ocho servicios de dominio]
    D --> P[(Supabase)]
    D --> I[Inventario y worker de stock]
    I --> R[RabbitMQ y canal REST hacia Booking]
```

Las respuestas vuelven por la conexión HTTPS. El bloque de servicios no significa que cada consulta invoque los ocho. El stock se publica desde Inventario; el teléfono no publica mensajes directamente en RabbitMQ.

Los destinos están en [ApiService.cs, líneas 27 y 28](../../SocioMobileApp/Core/ApiService.cs#L27):

- `AzureBase`: gateway de Kawsay en Azure, para las lecturas públicas del catálogo.
- `ClientBase`: aplicación de Vercel, para identidad y operaciones del cliente a través del BFF.

Se utilizan dos destinos porque el token de sesión del usuario y las credenciales de integración cumplen funciones distintas. El BFF valida al usuario y firma la llamada del servidor al gateway; no se coloca una API key administrativa dentro del APK para saltar esa frontera.

## Cómo arranca la aplicación

1. [MainActivity.cs](../../SocioMobileApp/Platforms/Android/MainActivity.cs) y [MainApplication.cs](../../SocioMobileApp/Platforms/Android/MainApplication.cs) proporcionan las entradas Android.
2. [MauiProgram.CreateMauiApp](../../SocioMobileApp/MauiProgram.cs#L8) configura MAUI, fuentes, `HttpClient`, almacenamiento privado, servicios, ViewModels y páginas.
3. [App.xaml](../../SocioMobileApp/App.xaml) carga colores y estilos compartidos. [App.xaml.cs](../../SocioMobileApp/App.xaml.cs) crea la ventana con `AppShell`.
4. [AppShell.xaml](../../SocioMobileApp/AppShell.xaml) declara las pestañas **Explorar**, **Reservas** y **Cuenta**.
5. [AppShell.xaml.cs](../../SocioMobileApp/AppShell.xaml.cs#L4) asigna las páginas y registra rutas de detalle, comprobante e inicio de sesión.

El contenedor de inyección de dependencias entrega a cada página su ViewModel y a los ViewModels el `ApiService`. Este cliente HTTP y el almacenamiento seguro se registran como servicios compartidos; las páginas y ViewModels se registran como transitorios. Las páginas raíz asignadas al Shell permanecen asociadas a sus pestañas.

## MVVM y enlace de datos

**MVVM** separa la pantalla, su estado y los datos:

| Capa | Responsabilidad | Ejemplo |
|---|---|---|
| View | Presenta controles y recoge acciones. | `CatalogoPage.xaml` |
| ViewModel | Mantiene la lista, búsqueda, carga y comandos de esa pantalla. | `CatalogoViewModel.cs` |
| Model | Representa los datos recibidos o enviados. | `ServicioModel` en `Models.cs` |
| Servicio HTTP | Habla con el API y convierte sus respuestas. | `ApiService.cs` |

```mermaid
sequenceDiagram
    participant U as Usuario
    participant V as Vista XAML
    participant VM as ViewModel
    participant A as ApiService
    participant API as Backend Kawsay
    U->>V: Actualizar alojamientos
    V->>VM: RefreshCatalogoCommand
    VM->>A: GetCatalogoAsync
    A->>API: GET alojamientos
    API-->>A: JSON del catálogo
    A-->>VM: Lista de ServicioModel
    VM-->>V: Actualiza Servicios y estado de carga
    V-->>U: Presenta los alojamientos
```

Un ejemplo de enlace es `ItemsSource="{Binding Servicios}"` en la vista. Al cambiar la colección del ViewModel, la pantalla puede presentar los elementos sin construir manualmente cada tarjeta desde el código.

`[ObservableProperty]` genera propiedades con notificación de cambios y `[RelayCommand]` genera comandos desde métodos. Ambos provienen de CommunityToolkit.Mvvm. `x:DataType` declara el tipo de datos de la vista o plantilla para los enlaces compilados. [Enlaces compilados en MAUI](https://learn.microsoft.com/dotnet/maui/fundamentals/data-binding/compiled-bindings).

## Mapa de pantallas y código

| Pantalla | Qué hace | Vista | Lógica |
|---|---|---|---|
| Explorar | Catálogo, fotos, tarifa base y búsqueda por nombre o ciudad. | [CatalogoPage.xaml](../../SocioMobileApp/Views/CatalogoPage.xaml) | [CatalogoViewModel.cs](../../SocioMobileApp/ViewModels/CatalogoViewModel.cs) |
| Detalle | Alojamiento, fechas, ocupantes, disponibilidad y datos del titular. | [DetallePage.xaml](../../SocioMobileApp/Views/DetallePage.xaml) | [DetalleViewModel.cs](../../SocioMobileApp/ViewModels/DetalleViewModel.cs) |
| Mis reservas | Lista de reservas autorizadas, comprobante y cancelación. | [MisReservasPage.xaml](../../SocioMobileApp/Views/MisReservasPage.xaml) | [MisReservasViewModel.cs](../../SocioMobileApp/ViewModels/MisReservasViewModel.cs) |
| Cuenta | Inicio de sesión, registro y cierre de sesión. | [LoginPage.xaml](../../SocioMobileApp/Views/LoginPage.xaml) | [LoginViewModel.cs](../../SocioMobileApp/ViewModels/LoginViewModel.cs) |
| Comprobante | Localizador, QR y datos reales de la reserva. | [VoucherQrPage.xaml](../../SocioMobileApp/Views/VoucherQrPage.xaml) | [VoucherQrPage.xaml.cs](../../SocioMobileApp/Views/VoucherQrPage.xaml.cs) |

Los archivos `.xaml.cs` conectan la página con el ViewModel, atienden el ciclo de vida y manejan acciones propias de la vista. Por ejemplo, [CatalogoPage.xaml.cs](../../SocioMobileApp/Views/CatalogoPage.xaml.cs) inicia la carga al aparecer y detiene el sondeo al salir. El ViewModel actualiza cada 12 segundos mientras está activo; la búsqueda filtra el catálogo descargado, no cambia el catálogo del servidor.

El aspecto visual se controla desde [Mobile.xaml](../../SocioMobileApp/Resources/Styles/Mobile.xaml), [Colors.xaml](../../SocioMobileApp/Resources/Styles/Colors.xaml) y los recursos de [Images](../../SocioMobileApp/Resources/Images). Los colores del tema Android están en [colors.xml](../../SocioMobileApp/Platforms/Android/Resources/values/colors.xml).

## Operaciones HTTP y métodos que las implementan

Las rutas siguientes se añaden al destino indicado. El contrato completo está en [CONTRATO-HTTP.txt](../../SocioMobileApp/CONTRATO-HTTP.txt).

| Operación | Destino y ruta | Método del cliente |
|---|---|---|
| Catálogo | Azure: `GET alojamientos` con paginación. | [GetCatalogoAsync, línea 69](../../SocioMobileApp/Core/ApiService.cs#L69) |
| Detalle | Azure: `GET alojamientos/{id}`. | [GetDetalleAsync, línea 81](../../SocioMobileApp/Core/ApiService.cs#L81) |
| Habitaciones | Azure: `GET alojamientos/{id}/habitaciones`. | [GetTiposAsync, línea 83](../../SocioMobileApp/Core/ApiService.cs#L83) |
| Login y registro | Vercel: `POST api/v1/auth/login` o `register`. | [LoginAsync, línea 46](../../SocioMobileApp/Core/ApiService.cs#L46) |
| Disponibilidad | Vercel: `POST api/v2/web/availability`. | [ConsultarAsync, línea 86](../../SocioMobileApp/Core/ApiService.cs#L86) |
| Preparación de compra | Vercel: `POST api/v2/web/orders/preview`. | [PrepareCoreAsync, línea 113](../../SocioMobileApp/Core/ApiService.cs#L113) |
| Compra | Vercel: `POST api/v2/web/orders/create`. | [PurchaseAsync, línea 132](../../SocioMobileApp/Core/ApiService.cs#L132) |
| Mis reservas | Vercel: `GET api/v2/web/orders`. | [GetReservasAsync, línea 144](../../SocioMobileApp/Core/ApiService.cs#L144) |
| Cancelación | Vercel: `POST api/v2/web/orders/{id}/cancel`. | [CancelAsync, línea 145](../../SocioMobileApp/Core/ApiService.cs#L145) |

Todos pasan por [SendAsync, línea 163](../../SocioMobileApp/Core/ApiService.cs#L163), que restringe los destinos, construye cabeceras por solicitud, aplica timeout y convierte errores del API. El tiempo de lectura es de 20 segundos y el de mutaciones de 45 segundos. Un fallo no se transforma en una lista ficticia de alojamientos.

## Sesión y almacenamiento seguro

[PrivateStore.cs](../../SocioMobileApp/Services/PrivateStore.cs#L3) implementa `IPrivateStore` con `SecureStorage`. El cliente lo utiliza para la sesión y las intenciones pendientes de compra o cancelación.

- [RestoreSessionAsync](../../SocioMobileApp/Core/ApiService.cs#L36) intenta recuperar y validar la sesión.
- [LoginAsync](../../SocioMobileApp/Core/ApiService.cs#L46) utiliza el acceso existente del sistema y admite el rol de cliente.
- [LogoutAsync](../../SocioMobileApp/Core/ApiService.cs#L64) elimina la sesión local y solicita su cierre.
- [SendAsync](../../SocioMobileApp/Core/ApiService.cs#L163) añade Bearer solo cuando corresponde y elimina una sesión rechazada con 401 en solicitudes autenticadas.

Las claves B2B y de microservicios se quedan en los servidores. La contraseña de RabbitMQ no es necesaria para usar la app. El usuario autenticado y el huésped titular son conceptos distintos que el servidor relaciona según sus reglas.

## Compra y protección ante cortes de red

1. El usuario elige fechas y ocupantes. La app valida datos y pide una cotización al servidor.
2. Si se cambian esos datos, [DetalleViewModel.Changed](../../SocioMobileApp/ViewModels/DetalleViewModel.cs#L52) invalida la cotización local y exige consultar de nuevo.
3. [PrepareCoreAsync](../../SocioMobileApp/Core/ApiService.cs#L113) obtiene la previsualización, genera UUID v4 para la intención y guarda el cuerpo exacto **antes** del POST de compra.
4. [PurchaseAsync](../../SocioMobileApp/Core/ApiService.cs#L132) verifica el propietario y la antigüedad del intento, y envía esa clave de idempotencia.
5. Si la respuesta es incierta, el intento sigue guardado. El reintento usa el mismo cuerpo y la misma clave; no crea otra intención automáticamente.

El bloqueo de preparación evita preparar dos compras distintas a la vez. Después de 23 horas se bloquea el reintento local para no sobrepasar la retención mínima de idempotencia del servidor. Una cotización firmada puede vencer antes: se debe revisar Mis reservas o recepción antes de descartar el intento. Descartarlo localmente no cancela una reserva en el servidor.

El total final llega del backend. La app muestra tarifa base y total como conceptos distintos, sin volver a sumar impuestos ni sustituir la política del canal. El puente actual limita la selección compatible a `SUITE_DELUXE`; la app obtiene su nombre y capacidades reales y no inventa otros tipos disponibles.

## Cancelación y respuestas que llegan tarde

[CancelAsync](../../SocioMobileApp/Core/ApiService.cs#L145) guarda una clave estable para la cancelación y utiliza la respuesta del servidor. La aplicación oculta la acción en estados no cancelables, como `CHECKED_IN`, `CHECKED_OUT` o `CANCELLED`.

El servidor decide la penalidad y el reembolso. La app no debe deducir que toda cancelación devuelve el 100 %.

[MisReservasViewModel](../../SocioMobileApp/ViewModels/MisReservasViewModel.cs) coordina la actualización de la lista y la mutación. [ResponseEpoch](../../SocioMobileApp/Core/ApiService.cs#L199) permite descartar lecturas anteriores: una respuesta iniciada antes de cancelar no debe volver a pintar la reserva como confirmada después.

## JSON y publicación Release

[MobileJson.cs](../../SocioMobileApp/Core/MobileJson.cs#L7) declara los tipos que necesita serializar mediante un contexto generado. Así las conversiones del cliente no dependen de reflexión JSON eliminada por el enlazado de Release. [Models.cs](../../SocioMobileApp/Core/Models.cs) adapta datos del catálogo, tipos de habitación, reservas y cantidades monetarias.

El proyecto configura `JsonSerializerIsReflectionEnabledByDefault=false` y `RunAOTCompilation=false`. El segundo ajuste corresponde a esta entrega de pruebas y no elimina la necesidad de compilar y validar Release. La generación de JSON y los enlaces XAML compilados son mecanismos diferentes.

## Comprobante y QR

[VoucherQrPage.xaml.cs, línea 8](../../SocioMobileApp/Views/VoucherQrPage.xaml.cs#L8) recibe la reserva y genera con QRCoder el contenido `BOOKING-RESERVA:` seguido del localizador real. Solo muestra el QR en los estados previstos y comprueba que la sesión siga perteneciendo al propietario al volver a la página.

El QR identifica una reserva. No registra automáticamente un check-in, no ejecuta un cobro y no reemplaza la revisión del documento en recepción.

## Cómo se genera y verifica el APK

Desde `SocioMobileApp`, en PowerShell:

```powershell
.\tools\mobile.ps1 -Action Build
.\tools\mobile.ps1 -Action Test
.\tools\mobile.ps1 -Action Test -Live
.\tools\mobile.ps1 -Action Publish
.\tools\verify-apk.ps1
```

| Archivo | Función |
|---|---|
| [global.json](../../SocioMobileApp/global.json) | Selección del SDK .NET. |
| [SocioMobileApp.csproj](../../SocioMobileApp/SocioMobileApp.csproj) | Destino, versión 1.1, código de versión 2 y dependencias. |
| [mobile.ps1](../../SocioMobileApp/tools/mobile.ps1) | Usa SDK, Android SDK y JDK locales, compila, prueba o publica y copia el paquete a `delivery`. |
| [verify-apk.ps1](../../SocioMobileApp/tools/verify-apk.ps1) | Comprueba firma, identificador y opciones del manifiesto. |
| [AndroidManifest.xml](../../SocioMobileApp/Platforms/Android/AndroidManifest.xml) | Permisos y restricciones de la aplicación Android. |
| [verify-isolation.cjs](../../SocioMobileApp/tools/verify-isolation.cjs) | Revisa cambios protegidos, secretos en fuentes y hashes de contratos. |

El APK es generado y está excluido de Git. La carpeta local `delivery` contiene el paquete; el código para reconstruirlo sí está en el repositorio. La entrega usa firma del SDK para pruebas: no equivale a una publicación en Google Play ni a una firma de distribución definitiva.

## Pruebas y alcance demostrado

[Tests/Program.cs](../../SocioMobileApp/Tests/Program.cs) verifica el núcleo con escenarios controlados de HTTP, modelos, sesión, compra y cancelación. El modo `-Live` añade lecturas reales; no compra ni cancela automáticamente reservas de producción.

En [evidence](../../SocioMobileApp/evidence) se conservan resultados fechados. La ejecución local del rediseño 1.1 pasó **34 comprobaciones**. La ejecución anterior con lecturas en vivo pasó **38**; son ejecuciones de distinto alcance y no deben sumarse ni presentarse como una prueba física del APK.

La firma del APK fue verificada. La revisión visual, la instalación y los flujos completos en un teléfono deben contrastarse con [PRUEBAS-EN-TELEFONO.txt](../../SocioMobileApp/PRUEBAS-EN-TELEFONO.txt). La compilación y las pruebas del núcleo no acreditan por sí solas que se haya completado una compra real desde el dispositivo.

## Ruta de exposición ante el profesor

1. Abrir `SocioMobileApp.csproj` y explicar MAUI, el destino Android y la versión.
2. Abrir `MauiProgram.cs` para mostrar cómo se registran páginas, ViewModels y servicios.
3. Abrir `AppShell.xaml` para enseñar las pestañas y las rutas.
4. Comparar `CatalogoPage.xaml` con `CatalogoViewModel.cs`: enlace de lista y comando de actualización.
5. Abrir `ApiService.cs` para mostrar los dos destinos y las llamadas HTTP reales.
6. Mostrar `PrepareCoreAsync`, persistencia de la intención y clave de idempotencia.
7. Mostrar `PrivateStore.cs`, `VoucherQrPage.xaml.cs` y los scripts de publicación y verificación.

> La migración a MAUI agrega una interfaz nativa sobre el sistema existente. La vista XAML se enlaza al ViewModel, el ViewModel llama a ApiService y este utiliza el gateway o el BFF según la operación. Las reglas de inventario, precios y reservas permanecen en el servidor; el cliente protege la sesión y conserva la intención de compra para reintentar sin duplicarla.
