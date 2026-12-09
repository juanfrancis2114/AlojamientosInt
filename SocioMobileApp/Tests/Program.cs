using System.Net;
using System.Text;
using System.Text.Json;
using Kawsay.Mobile.Core;

var checks = new List<string>();
void Check(bool value, string label) { if (!value) throw new Exception("FAIL: " + label); checks.Add(label); Console.WriteLine("PASS: " + label); }
JsonElement Json(string text) { using var doc = JsonDocument.Parse(text); return doc.RootElement.Clone(); }
Check(!JsonSerializer.IsReflectionEnabledByDefault, "JSON verificado sin reflexión, igual que el APK Release recortado");
var numeric = MobileJson.Read<ServicioModel>(Json("""{"id":123,"nombre":"Hotel de prueba","price":{"total":"45.00"},"fotos":[{"url":"https://example.org/foto.jpg"}]}"""))!;
Check(numeric.Id == "123" && numeric.Precio == 45 && numeric.FotoPrincipal == "https://example.org/foto.jpg", "IDs numéricos, precio anidado y foto de objeto sin perder el ítem");
var missing = MobileJson.Read<ServicioModel>(Json("""{"id":{},"precioPorNoche":null,"fotos":[23]}"""))!;
Check(missing.Id == "" && missing.Precio is null && missing.SinFoto && missing.PrecioTexto == "Precio no disponible", "Ausencias sin identificadores, precios ni fotos inventados");
Check(JsonCampos.Numero(Json("\"$1,250.50\"")) == 1250.50m, "Dinero decimal exacto");
Check(JsonCampos.Lista(Json("{\"data\":[{\"id\":1}],\"metadata\":{}}")).Count() == 1 && !JsonCampos.Lista(Json("[]")).Any(), "Envolturas y catálogo vacío sin mocks");
var cancelled = new ReservaModel(Json("""{"canonical":{"orderId":"test-order","codigoReserva":"BK-HOTEL-TEST","estado":"CANCELLED"}}"""));
Check(!cancelled.PermiteSolicitarCancelacion && cancelled.Codigo == "BK-HOTEL-TEST", "Cancelar oculta la acción y conserva el localizador real");
foreach (var state in new[] { "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "UNKNOWN" })
    Check(!new ReservaModel(Json("{\"canonical\":{\"orderId\":\"test\",\"estado\":\"" + state + "\"}}")).PermiteSolicitarCancelacion, "Estado no cancelable: " + state);
var refund = new ReservaModel(Json("""{"canonical":{"orderId":"test-order","estado":"CONFIRMED","politicaCancelacionAplicable":{"esReembolsable":true,"reembolso100HastaFecha":"2030-01-01T14:00:00-05:00"}}}"""));
Check(refund.ReembolsoCompleto(DateTimeOffset.Parse("2030-01-01T18:59:59Z")) && !refund.ReembolsoCompleto(DateTimeOffset.Parse("2030-01-01T19:00:01Z")), "Política del servidor con offset UTC-5, sin ventana fija inventada");
var stay = new Estancia("HTL-TEST", "2030-01-02", "2030-01-04", 2, 4, 0, []);
ApiService.ValidateStay(stay);
try { ApiService.ValidateStay(stay with { Checkout = "2030-01-02" }); Check(false, "Salida válida"); } catch (ApiException) { Check(true, "Rechaza estancia sin noches"); }
try { ApiService.ValidateStay(stay with { Ninos = 1 }); Check(false, "Edades completas"); } catch (ApiException) { Check(true, "No inventa edades de niños"); }
var epoch = new ResponseEpoch(); var old = epoch.Current; epoch.Advance();
Check(!epoch.Accept(old) && epoch.Accept(epoch.Current), "Respuestas anteriores a una cancelación se descartan");

var store = new MemoryStore();
var handler = new ScriptedHandler();
using var http = new HttpClient(handler) { Timeout = Timeout.InfiniteTimeSpan };
var api = new ApiService(http, store);
await api.LoginAsync("guest@example.org", "test-password-123");
Check(api.IsLoggedIn && store.Values.ContainsKey("kawsay.session"), "Inicio de sesión de cliente con persistencia privada");
var catalog = await api.GetCatalogoAsync();
Check(catalog.Count == 2 && catalog[1].Id == "2", "Lee todas las páginas de Azure");
Check(handler.Requests.Where(r => r.Path.StartsWith("/api/v2/alojamientos")).All(r => r.Token is null && r.Key is null), "Lecturas públicas sin token ni Idempotency-Key");
var quote = await api.ConsultarAsync(stay);
Check(quote?.Total == 238m, "Usa el total final devuelto por el puente, sin recalcular impuestos");
var attempt = await api.PrepareAsync(stay, new("Cliente", "Prueba", "PASAPORTE", "TEST0001", "+593000000000"), quote!);
var concurrent = await Task.WhenAll(api.PrepareAsync(stay, new("Cliente", "Prueba", "PASAPORTE", "TEST0001", "+593000000000"), quote!), api.PrepareAsync(stay, new("Cliente", "Prueba", "PASAPORTE", "TEST0001", "+593000000000"), quote!));
Check(concurrent.All(p => p.IdempotencyKey == attempt.IdempotencyKey) && handler.Requests.Count(r => r.Path.EndsWith("/orders/preview")) == 1, "Preparaciones concurrentes conservan una sola intención y previsualización");
try { await api.PrepareAsync(stay, new("Otro", "Titular", "PASAPORTE", "TEST0002", "+593000000000"), quote!); Check(false, "Otra intención bloqueada"); } catch (ApiException e) { Check(e.Status == 409, "Una compra pendiente no se sustituye por otra intención"); }
Check(Guid.TryParse(attempt.IdempotencyKey, out var guid) && guid.ToString()[14] == '4', "Clave UUID v4 por intención");
try { await api.PurchaseAsync(attempt); Check(false, "Se simula corte de red"); } catch (ApiException e) { Check(e.Status == 0, "Corte de red tratado como resultado incierto"); }
var pendingAfterFailure = await api.GetPendingAsync();
Check(pendingAfterFailure?.IdempotencyKey == attempt.IdempotencyKey && pendingAfterFailure.Payload.GetRawText() == attempt.Payload.GetRawText(), "Intención preservada tras timeout/red");
// Simular reinicio: mismo almacenamiento seguro, nuevo servicio.
var restoredApi = new ApiService(http, store); await restoredApi.RestoreSessionAsync();
var recovered = await restoredApi.GetPendingAsync();
Check(recovered is not null && recovered.IdempotencyKey == attempt.IdempotencyKey && recovered.Payload.GetRawText() == attempt.Payload.GetRawText(), "Recupera cuerpo y clave originales al reabrir la app");
var reserved = await restoredApi.PurchaseAsync(recovered!);
Check(reserved.Codigo == "BK-HOTEL-TEST" && await restoredApi.GetPendingAsync() is null, "Éxito real limpia únicamente el intento completado");
var creates = handler.Requests.Where(r => r.Path.EndsWith("/orders/create")).ToList();
Check(creates.Count == 2 && creates[0].Key == creates[1].Key && creates[0].Body == creates[1].Body, "Reintentar no cambia cuerpo, precio congelado ni clave");
Check(!http.DefaultRequestHeaders.Contains("Idempotency-Key") && !http.DefaultRequestHeaders.Contains("Authorization"), "No mezcla cabeceras compartidas entre sondeo y compras");
try { await restoredApi.CancelAsync(reserved); Check(false, "Cancelación falla una vez"); } catch (ApiException e) { Check(e.Status == 503 && e.Message == "Proveedor temporalmente inactivo", "Presenta detail RFC 7807 sin ocultar el error"); }
var result = await restoredApi.CancelAsync(reserved);
Check(result.Estado == "CANCELLED" && !result.PermiteSolicitarCancelacion, "Cancelación toma el estado confirmado por el servidor");
var cancels = handler.Requests.Where(r => r.Path.EndsWith("/cancel")).ToList();
Check(cancels.Count == 2 && cancels[0].Key == cancels[1].Key && cancels[0].Body == "{}", "Cancelación reintentable con clave estable y cuerpo compatible con el puente");
try { await api.SendAsync(ApiService.ClientBase, "api/v2/web/test-malformed", HttpMethod.Get); Check(false, "JSON válido"); } catch (ApiException e) { Check(e.Status == 502, "Un HTML exitoso no se convierte en catálogo vacío"); }
try { await api.SendAsync(ApiService.ClientBase, "api/v2/web/test-unauthorized", HttpMethod.Get, authenticated: true); Check(false, "Sesión vigente"); } catch (ApiException e) { Check(e.Status == 401 && !api.IsLoggedIn, "401 elimina sesión expirada sin cambiar el backend"); }
Check(handler.Requests.All(r => !r.Path.Contains("admin") && !r.Path.Contains("cart")), "Solo rutas del cliente, sin administración ni carrito");
Check(ApiService.MutationTimeout.TotalSeconds == 45 && ApiService.ReadTimeout.TotalSeconds == 20, "Timeouts de 45 segundos para mutaciones y 20 para lecturas");

if (args.Contains("--live"))
{
    using var liveHttp = new HttpClient(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = Timeout.InfiniteTimeSpan };
    var live = new ApiService(liveHttp, new MemoryStore());
    var real = await live.GetCatalogoAsync();
    Check(real.All(h => !string.IsNullOrEmpty(h.Id)), "EN VIVO: catálogo público Azure con identificadores reales");
    if (real.FirstOrDefault() is { } hotel)
    {
        var detail = await live.GetDetalleAsync(hotel.Id); var types = await live.GetTiposAsync(hotel.Id);
        Check(detail.Id == hotel.Id && types.Count > 0, "EN VIVO: detalle y tipos existentes de Azure");
    }
    var config = await live.SendAsync(ApiService.ClientBase, "api/v2/web/config", HttpMethod.Get);
    Check(JsonCampos.Texto(config, "mode") == "azure", "EN VIVO: puente de clientes conectado a Azure");
    var session = await live.SendAsync(ApiService.ClientBase, "api/v1/auth/session", HttpMethod.Get);
    Check(JsonCampos.Campo(session, "user").ValueKind == JsonValueKind.Null, "EN VIVO: sesión anónima sin datos privados");
}
Directory.CreateDirectory("evidence");
using (var output = File.Create("evidence/tests-core.json"))
using (var writer = new Utf8JsonWriter(output, new JsonWriterOptions { Indented = true }))
{
    writer.WriteStartObject(); writer.WriteString("date", DateTimeOffset.UtcNow); writer.WriteNumber("checks", checks.Count); writer.WriteBoolean("passed", true); writer.WriteBoolean("reflectionDisabled", true); writer.WriteBoolean("liveReadOnly", args.Contains("--live")); writer.WriteBoolean("livePurchases", false);
    writer.WriteStartArray("tests"); foreach (var item in checks) writer.WriteStringValue(item); writer.WriteEndArray(); writer.WriteEndObject();
}
Console.WriteLine($"{checks.Count} verificaciones correctas.");

sealed class MemoryStore : IPrivateStore
{
    public Dictionary<string, string> Values { get; } = new();
    public Task<string?> GetAsync(string key) => Task.FromResult(Values.GetValueOrDefault(key));
    public Task SetAsync(string key, string value) { Values[key] = value; return Task.CompletedTask; }
    public void Remove(string key) => Values.Remove(key);
}
record RequestRecord(string Path, string? Key, string? Token, string Body);
sealed class ScriptedHandler : HttpMessageHandler
{
    public List<RequestRecord> Requests { get; } = new();
    private int purchases; private int cancellations;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var path = request.RequestUri!.PathAndQuery;
        Requests.Add(new(path, request.Headers.TryGetValues("Idempotency-Key", out var keys) ? keys.Single() : null, request.Headers.Authorization?.Parameter, request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken)));
        var status = HttpStatusCode.OK; string json;
        if (path.EndsWith("/auth/login")) json = """{"access_token":"test-only-user-token","expires_in":3600,"user":{"id":"test-user","role":"customer","name":"Cliente Prueba","email":"guest@example.org"}}""";
        else if (path.EndsWith("/auth/me")) json = "{}";
        else if (path.Contains("page=1")) json = """{"data":[{"id":"1"}],"metadata":{"has_next":true}}""";
        else if (path.Contains("page=2")) json = """{"data":[{"id":2}],"metadata":{"has_next":false}}""";
        else if (path.EndsWith("/availability")) json = """{"data":{"available":true,"products":[{"id":"signed-product-test-only","total_price":"238.00","nights":2,"cancellation":"Política de prueba"}]}}""";
        else if (path.EndsWith("/orders/preview")) json = """{"data":{"order_preview_id":"signed-preview-test-only","total_price":"238.00"}}""";
        else if (path.EndsWith("/orders/create")) { if (++purchases == 1) throw new HttpRequestException("simulated offline"); json = """{"order_id":"test-order","locator":"BK-HOTEL-TEST","canonical":{"orderId":"test-order","codigoReserva":"BK-HOTEL-TEST","estado":"CONFIRMED"}}"""; status = HttpStatusCode.Created; }
        else if (path.EndsWith("/cancel")) { if (++cancellations == 1) { status = HttpStatusCode.ServiceUnavailable; json = """{"detail":"Proveedor temporalmente inactivo","status":503}"""; } else json = """{"canonical":{"orderId":"test-order","codigoReserva":"BK-HOTEL-TEST","estado":"CANCELLED"}}"""; }
        else if (path.EndsWith("test-malformed")) json = "<html>not json</html>";
        else if (path.EndsWith("test-unauthorized")) { status = HttpStatusCode.Unauthorized; json = """{"detail":"Sesión vencida"}"""; }
        else throw new Exception("Unexpected test endpoint: " + path);
        return new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
    }
}
