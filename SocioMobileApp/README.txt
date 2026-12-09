Kawsay Estancias para Android — RDA3

Esta app .NET MAUI es un cliente nuevo, separado de la web y de los microservicios.
No requiere cambiar Azure, Supabase, RabbitMQ, Docker ni el contrato RDA2.
Los archivos de backend y las credenciales existentes permanecen en su ubicación.

QUÉ PERMITE
- Explorar el catálogo público de Azure, ver detalle y tipos reales.
- Elegir entrada/salida (1 a 30 noches), habitaciones, adultos y edades de niños.
- Consultar disponibilidad y el precio final del servidor antes de confirmar.
- Entrar o registrarse como huésped mediante el acceso existente de Kawsay.
- Confirmar una reserva individual, ver sus detalles y el voucher con QR.
- Consultar las reservas autorizadas para la cuenta y solicitar cancelaciones.

CÓMO PROBARLA
1. Usa el APK en delivery/Kawsay-Estancias-RDA3.apk después de ejecutar Publish.
   También queda el original *-Signed.apk en bin/Release/net10.0-android/android-arm64/publish/.
2. Copia el APK al teléfono y ábrelo para instalarlo.
   Destino de esta entrega: Android 6 o posterior, procesador ARM64.
3. Abre Kawsay Estancias. El catálogo se consulta en Azure, sin iniciar sesión.
4. Abre un alojamiento. Elige fechas futuras con inventario, cantidades y edades.
   Pulsa Consultar disponibilidad y precio. El tipo solo se habilita si hay cupo.
5. En Mi cuenta, usa una cuenta de huésped existente o crea tu propia cuenta.
   Las credenciales de administración no habilitan esta app de clientes.
6. Completa los datos del titular y confirma el precio mostrado.
   Esta acción sí crea una reserva real y descuenta inventario.
7. Abre Mis Reservas, consulta el voucher y revisa habitaciones, noches y ocupantes.
   Una cancelación confirmada también es una operación real.
8. Para recepción, limpieza, administración y monitoreo sigue usando la web.

No se insertan registros de prueba automáticamente al abrir la app.
No hay fotos, tarifas ni existencias ficticias cuando faltan datos.
Si el catálogo está vacío se muestra Reintentar. Un fallo se informa como fallo.

COMPILAR EN ESTA COMPUTADORA (PowerShell, desde SocioMobileApp)
  .\tools\mobile.ps1 -Action Build
  .\tools\mobile.ps1 -Action Test
  .\tools\mobile.ps1 -Action Test -Live
  .\tools\mobile.ps1 -Action Publish

El script usa el SDK local instalado en %LOCALAPPDATA%\KawsayRda3\dotnet,
junto a android-sdk y jdk de esa misma carpeta. En otro equipo puedes usar
.NET 10 + workload maui-android y tus rutas AndroidSdkDirectory/JavaSdkDirectory.
global.json acepta la última banda disponible de .NET 10.
El repositorio no incluye SDKs, bin/, obj/, APKs, tokens ni claves de firma.

VALIDACIÓN
- evidence/tests-core.json: resultado de pruebas del núcleo, separando las
  lecturas en vivo de las simulaciones de red usadas exclusivamente en Tests/.
- evidence/isolation.json: archivos protegidos, contratos y revisión de secretos.
- evidence/build.json y publish.json: resultados de compilación/publicación.
- No se ha confirmado la ejecución en un teléfono: adb no detectó uno conectado.
  Completa la lista de PRUEBAS-EN-TELEFONO.txt antes de declarar la defensa lista.
- Las pruebas automatizadas no compran ni cancelan reservas de producción.

DECISIONES PARA CONSERVAR LO EXISTENTE
El catálogo se lee directamente del gateway de Azure. La autenticación del
cliente y las mutaciones usan el mismo BFF HTTPS de la web en Vercel, que
transmite las operaciones a los microservicios en Azure. El gateway de
integración no acepta directamente el token de sesión web. No se copió una
clave B2B al APK para eludir esa diferencia.
CONTRATO-HTTP.txt documenta cada ruta existente y sus cuerpos.

El puente actual selecciona SUITE_DELUXE internamente. La app obtiene de la API
el nombre, precio y capacidad de ese tipo, sin renombrarlo ni inventar otros.
Si una propiedad solo ofrece tipos incompatibles, la app informa la limitación.
No ofrece cambiar planes de tarifa porque ese acceso del BFF no lo expone.

El total de compra procede de la cotización del canal cliente/web. Puede incluir
IVA y tasa municipal. No se le suman impuestos en el teléfono ni se cambia la
política vigente del canal Booking. Una tarifa base no es el total final.

La política de cancelación real permite CANCELLED con o sin reembolso según
el plazo del plan. Por eso la app no impone 24 horas del ejemplo de la guía:
muestra la política real, avisa sobre penalidades y deja decidir al servidor.
Nunca ofrece cancelar CHECKED_IN, CHECKED_OUT o CANCELLED.

La clave de compra y el cuerpo exacto se guardan en SecureStorage antes del POST.
Un reintento conserva ambos incluso al reiniciar. El botón no admite doble toque.
Si el precio firmado caduca (el puente dura 30 minutos), el BFF puede rechazar el
reintento antes de llegar a la idempotencia del microservicio. En ese caso revisa
Mis Reservas/recepción; no se genera una compra nueva automáticamente.
Después de 23 horas se bloquea el reintento para no exceder la retención mínima
de idempotencia del servidor. Descartar un intento local no cancela una reserva.

El QR contiene BOOKING-RESERVA: seguido del código real. Es un voucher visual;
no se añadió un endpoint de escaneo ni se confirmó asistencia automáticamente.
El QR se oculta para reservas canceladas o estados ajenos a CONFIRMED/CHECKED_IN.

El APK Release de esta entrega usa la firma de desarrollo del SDK para pruebas.
No es una publicación en Google Play. La firma de distribución se configura
aparte con una clave privada que nunca debe almacenarse en Git.
AOT está desactivado para facilitar esta entrega de pruebas; se conserva Release
y el enlazado habitual. JSON usa metadatos generados, sin reflexión por defecto.

REFERENCIAS
- Guía del docente GUIA_MIGRACION_MAUI_SOCIOS_RDA3.md proporcionada por el usuario.
- Microsoft, instalación MAUI:
  https://learn.microsoft.com/dotnet/maui/get-started/installation
- Microsoft, dependencias Android:
  https://learn.microsoft.com/dotnet/android/getting-started/installation/dependencies
