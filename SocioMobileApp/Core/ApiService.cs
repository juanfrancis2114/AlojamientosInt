using System.Net;
using System.Globalization;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Kawsay.Mobile.Core;

public interface IPrivateStore
{
    Task<string?> GetAsync(string key);
    Task SetAsync(string key, string value);
    void Remove(string key);
}

public sealed class ApiException(int status, string message, string? code = null) : Exception(message)
{
    public int Status { get; } = status;
    public string? Code { get; } = code;
    public bool ResultadoIncierto => Status is 0 or 408 or 409 or 429 || Status >= 500;
}

public sealed class ApiService(HttpClient http, IPrivateStore store)
{
    private readonly SemaphoreSlim preparationGate = new(1, 1);
    public const string AzureBase = "https://kawsay-alo-6ac3f73-gateway.agreeablesea-9344b1ea.chilecentral.azurecontainerapps.io/api/v2/";
    public const string ClientBase = "https://booking-prototipo-alojamientos.vercel.app/";
    public static readonly TimeSpan ReadTimeout = TimeSpan.FromSeconds(20);
    public static readonly TimeSpan MutationTimeout = TimeSpan.FromSeconds(45);
    public UserSession? Session { get; private set; }
    public bool IsLoggedIn => Session is { } s && s.ExpiresAt > DateTimeOffset.UtcNow;
    public static string Fingerprint(object value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(MobileJson.Serialize(value))));
    public static string AttemptKey(string userId) => "kawsay.purchase." + userId;

    public async Task RestoreSessionAsync()
    {
        var saved = await store.GetAsync("kawsay.session");
        if (saved is null) return;
        try { Session = MobileJson.Read<UserSession>(saved); }
        catch (JsonException) { store.Remove("kawsay.session"); }
        if (!IsLoggedIn) { Session = null; store.Remove("kawsay.session"); return; }
        try { await SendAsync(ClientBase, "api/v1/auth/me", HttpMethod.Get, authenticated: true); }
        catch (ApiException ex) when (ex.Status is 401 or 403) { Session = null; store.Remove("kawsay.session"); }
    }
    public async Task LoginAsync(string email, string password, string? nombre = null)
    {
        var payload = new LoginRequest(email.Trim(), password, nombre?.Trim());
        var result = await SendAsync(ClientBase, "api/v1/auth/" + (nombre is null ? "login" : "register"), HttpMethod.Post, payload, timeout: MutationTimeout);
        var user = JsonCampos.Campo(result, "user");
        if (JsonCampos.Texto(user, "role") != "customer")
        {
            var adminToken = JsonCampos.Texto(result, "access_token");
            if (adminToken is not null) await SendAsync(ClientBase, "api/v1/auth/logout", HttpMethod.Post, new EmptyRequest(), explicitToken: adminToken);
            throw new ApiException(403, "Esta app es para huéspedes. Usa la web para administrar.");
        }
        var token = JsonCampos.Texto(result, "access_token");
        var id = JsonCampos.Texto(user, "id");
        if (token is null || id is null) throw new ApiException(502, "El servidor no devolvió una sesión válida.");
        Session = new(token, id, JsonCampos.Texto(user, "name") ?? "", JsonCampos.Texto(user, "email") ?? email, DateTimeOffset.UtcNow.AddSeconds(JsonCampos.Entero(result, "expires_in") ?? 3600));
        try { await store.SetAsync("kawsay.session", MobileJson.Serialize(Session)); }
        catch { Session = null; throw new ApiException(0, "No se pudo guardar la sesión de forma segura en el dispositivo."); }
    }
    public async Task LogoutAsync()
    {
        try { if (IsLoggedIn) await SendAsync(ClientBase, "api/v1/auth/logout", HttpMethod.Post, new EmptyRequest(), authenticated: true); }
        finally { Session = null; store.Remove("kawsay.session"); }
    }
    public async Task<List<ServicioModel>> GetCatalogoAsync(CancellationToken ct = default)
    {
        var items = new List<ServicioModel>();
        for (var page = 1; page <= 100; page++)
        {
            var root = await SendAsync(AzureBase, $"alojamientos?page={page}&limit=50", HttpMethod.Get, cancellationToken: ct);
            if (root.ValueKind != JsonValueKind.Array && JsonCampos.Campo(root, "data").ValueKind != JsonValueKind.Array) throw new ApiException(502, "El catálogo no tiene el formato esperado.");
            items.AddRange(JsonCampos.Lista(root).Select(e => MobileJson.Read<ServicioModel>(e)!).Where(s => s is not null));
            if (JsonCampos.Campo(JsonCampos.Campo(root, "metadata"), "has_next").ValueKind != JsonValueKind.True) return items;
        }
        throw new ApiException(422, "El catálogo requiere más filtros de los que ofrece esta app.");
    }
    public async Task<ServicioModel> GetDetalleAsync(string id, CancellationToken ct = default) =>
        MobileJson.Read<ServicioModel>(await SendAsync(AzureBase, "alojamientos/" + Uri.EscapeDataString(id), HttpMethod.Get, cancellationToken: ct)) ?? throw new ApiException(502, "Detalle no válido.");
    public async Task<List<TipoHabitacion>> GetTiposAsync(string id, CancellationToken ct = default) =>
        JsonCampos.Lista(await SendAsync(AzureBase, "alojamientos/" + Uri.EscapeDataString(id) + "/habitaciones", HttpMethod.Get, cancellationToken: ct)).Select(TipoHabitacion.From).ToList();

    public async Task<Quote?> ConsultarAsync(Estancia estancia, CancellationToken ct = default)
    {
        ValidateStay(estancia);
        var root = JsonCampos.Datos(await SendAsync(ClientBase, "api/v2/web/availability", HttpMethod.Post,
            new AvailabilityRequest(estancia.HotelId, estancia.Checkin, estancia.Checkout, new(estancia.Habitaciones, estancia.Adultos, estancia.EdadesNinos)), cancellationToken: ct));
        var products = JsonCampos.Campo(root, "products");
        if (JsonCampos.Campo(root, "available").ValueKind != JsonValueKind.True || products.ValueKind != JsonValueKind.Array || products.GetArrayLength() == 0) return null;
        var first = products[0];
        var productId = JsonCampos.Texto(first, "id");
        var total = JsonCampos.Numero(JsonCampos.Campo(first, "total_price"));
        if (productId is null || total is null) throw new ApiException(502, "La cotización no contiene precio o identificador. No se puede reservar.");
        return new(productId, total.Value, JsonCampos.Entero(first, "nights") ?? (DateOnly.Parse(estancia.Checkout).DayNumber - DateOnly.Parse(estancia.Checkin).DayNumber), JsonCampos.Texto(first, "cancellation") ?? "Consulta la política antes de confirmar.", Fingerprint(estancia));
    }
    public async Task<PurchaseAttempt?> GetPendingAsync()
    {
        RequireSession();
        var saved = await store.GetAsync(AttemptKey(Session!.UserId));
        if (saved is null) return null;
        try { return MobileJson.Read<PurchaseAttempt>(saved); }
        catch (JsonException) { throw new ApiException(0, "No se pudo recuperar el intento pendiente. Revisa Mis Reservas antes de realizar otra compra."); }
    }
    public async Task<PurchaseAttempt> PrepareAsync(Estancia stay, Titular holder, Quote quote)
    {
        await preparationGate.WaitAsync();
        try { return await PrepareCoreAsync(stay, holder, quote); }
        finally { preparationGate.Release(); }
    }
    private async Task<PurchaseAttempt> PrepareCoreAsync(Estancia stay, Titular holder, Quote quote)
    {
        RequireSession();
        ValidateStay(stay);
        if (quote.Fingerprint != Fingerprint(stay)) throw new ApiException(422, "Los datos cambiaron; consulta nuevamente la disponibilidad.");
        var pending = await GetPendingAsync();
        if (pending is not null)
        {
            if (pending.Fingerprint != Fingerprint(new BookingIntent(stay, holder))) throw new ApiException(409, "Hay otra compra pendiente. Revisa Mis Reservas y recupera ese intento antes de crear uno nuevo.");
            return pending;
        }
        var preview = JsonCampos.Datos(await SendAsync(ClientBase, "api/v2/web/orders/preview", HttpMethod.Post, new PreviewRequest(quote.ProductId, stay.HotelId), authenticated: true, timeout: MutationTimeout));
        var previewId = JsonCampos.Texto(preview, "order_preview_id") ?? throw new ApiException(502, "No se recibió la confirmación del precio.");
        var payload = MobileJson.Element(new PurchaseRequest(previewId, new(holder.Nombre.Trim(), holder.Apellido.Trim(), holder.TipoDocumento, holder.Documento.Trim(), holder.Telefono.Trim())));
        var attempt = new PurchaseAttempt(Session!.UserId, Guid.NewGuid().ToString(), Fingerprint(new BookingIntent(stay, holder)), payload, DateTimeOffset.UtcNow);
        // Persistir ANTES del POST: si se cierra la app tras enviarlo, el reintento usa exactamente el mismo cuerpo y clave.
        await store.SetAsync(AttemptKey(attempt.UserId), MobileJson.Serialize(attempt));
        return attempt;
    }
    public async Task<ReservaModel> PurchaseAsync(PurchaseAttempt attempt)
    {
        RequireSession();
        if (attempt.UserId != Session!.UserId) throw new ApiException(403, "El intento pertenece a otra cuenta.");
        if (DateTimeOffset.UtcNow - attempt.CreatedAt > TimeSpan.FromHours(23)) throw new ApiException(409, "El intento pendiente es antiguo. Revisa Mis Reservas y contacta recepción antes de intentar otra compra.");
        var response = await SendAsync(ClientBase, "api/v2/web/orders/create", HttpMethod.Post, attempt.Payload, attempt.IdempotencyKey, true, MutationTimeout);
        var order = new ReservaModel(JsonCampos.Datos(response));
        if (string.IsNullOrEmpty(order.Id) || string.IsNullOrEmpty(order.Codigo)) throw new ApiException(502, "Respuesta de reserva incompleta. Revisa Mis Reservas antes de reintentar.");
        store.Remove(AttemptKey(attempt.UserId));
        return order;
    }
    public void ClearRejectedAttempt() { RequireSession(); store.Remove(AttemptKey(Session!.UserId)); }
    public async Task<List<ReservaModel>> GetReservasAsync(CancellationToken ct = default) => JsonCampos.Lista(await SendAsync(ClientBase, "api/v2/web/orders", HttpMethod.Get, authenticated: true, cancellationToken: ct)).Select(e => new ReservaModel(e)).ToList();
    public async Task<ReservaModel> CancelAsync(ReservaModel order)
    {
        RequireSession();
        var storageKey = "kawsay.cancel." + Session!.UserId + "." + order.Id;
        var key = await store.GetAsync(storageKey) ?? Guid.NewGuid().ToString();
        await store.SetAsync(storageKey, key);
        var result = await SendAsync(ClientBase, "api/v2/web/orders/" + Uri.EscapeDataString(order.Id) + "/cancel", HttpMethod.Post, new EmptyRequest(), key, true, MutationTimeout);
        store.Remove(storageKey);
        return new ReservaModel(JsonCampos.Datos(result));
    }

    private void RequireSession() { if (!IsLoggedIn) throw new ApiException(401, "Inicia sesión para continuar."); }
    public static void ValidateStay(Estancia s)
    {
        if (!DateOnly.TryParseExact(s.Checkin, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var start) || !DateOnly.TryParseExact(s.Checkout, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var end) || end.DayNumber - start.DayNumber is < 1 or > 30)
            throw new ApiException(422, "La estancia debe ser de 1 a 30 noches, con salida posterior a la entrada.");
        if (s.Habitaciones is < 1 or > 50 || s.Adultos is < 1 or > 20 || s.Ninos is < 0 or > 10 || s.EdadesNinos.Length != s.Ninos || s.EdadesNinos.Any(a => a is < 0 or > 17)) throw new ApiException(422, "Revisa las cantidades y las edades de los niños (0 a 17). No se suponen edades.");
    }
    public async Task<JsonElement> SendAsync(string baseUrl, string path, HttpMethod method, object? body = null, string? key = null, bool authenticated = false, TimeSpan? timeout = null, CancellationToken cancellationToken = default, string? explicitToken = null)
    {
        if (baseUrl != AzureBase && baseUrl != ClientBase) throw new InvalidOperationException("Destino no permitido.");
        if (authenticated) RequireSession();
        using var request = new HttpRequestMessage(method, new Uri(new Uri(baseUrl), path));
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        request.Headers.Add("X-Correlation-ID", Guid.NewGuid().ToString());
        if (key is not null) request.Headers.Add("Idempotency-Key", key);
        var token = explicitToken ?? (authenticated ? Session!.Token : null);
        if (token is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null) request.Content = new StringContent(MobileJson.Serialize(body), Encoding.UTF8, "application/json");
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        cts.CancelAfter(timeout ?? ReadTimeout);
        try
        {
            using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cts.Token);
            var text = await response.Content.ReadAsStringAsync(cts.Token);
            JsonElement root = default;
            try { if (!string.IsNullOrWhiteSpace(text)) { using var doc = JsonDocument.Parse(text); root = doc.RootElement.Clone(); } }
            catch (JsonException) { if (response.IsSuccessStatusCode) throw new ApiException(502, "El servidor devolvió una respuesta no válida."); }
            if (!response.IsSuccessStatusCode)
            {
                var detail = JsonCampos.Texto(root, "detail", "message", "title");
                var arrayMessage = JsonCampos.Campo(root, "detail");
                if (detail is null && arrayMessage.ValueKind == JsonValueKind.Array) detail = string.Join(". ", arrayMessage.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString()));
                if (response.StatusCode == HttpStatusCode.Unauthorized && authenticated) { Session = null; store.Remove("kawsay.session"); }
                throw new ApiException((int)response.StatusCode, detail ?? $"Solicitud rechazada (HTTP {(int)response.StatusCode}).", JsonCampos.Texto(root, "code"));
            }
            return root;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested) { throw new ApiException(0, "Se agotó el tiempo de espera. La operación podría haberse registrado; reintenta con la misma clave o revisa Mis Reservas."); }
        catch (HttpRequestException) { throw new ApiException(0, "No se pudo conectar. Revisa tu conexión y reintenta."); }
    }
}

/// <summary>Evita pintar una lectura iniciada antes de una mutación o de salir de la pantalla.</summary>
public sealed class ResponseEpoch
{
    private long value;
    public long Current => Interlocked.Read(ref value);
    public long Advance() => Interlocked.Increment(ref value);
    public bool Accept(long startedAt) => Current == startedAt;
}
