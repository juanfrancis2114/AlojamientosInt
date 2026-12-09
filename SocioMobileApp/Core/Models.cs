using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Kawsay.Mobile.Core;

public static class JsonCampos
{
    public static string? Texto(JsonElement root, params string[] keys)
    {
        if (root.ValueKind != JsonValueKind.Object) return null;
        foreach (var key in keys)
            if (root.TryGetProperty(key, out var value))
            {
                var text = value.ValueKind switch { JsonValueKind.String => value.GetString(), JsonValueKind.Number => value.GetRawText(), _ => null };
                if (!string.IsNullOrWhiteSpace(text)) return text.Trim();
            }
        return null;
    }
    public static JsonElement Campo(JsonElement root, string key) => root.ValueKind == JsonValueKind.Object && root.TryGetProperty(key, out var v) ? v : default;
    public static decimal? Numero(JsonElement el)
    {
        if (el.ValueKind == JsonValueKind.Number && el.TryGetDecimal(out var n)) return n;
        if (el.ValueKind == JsonValueKind.String)
        {
            var value = el.GetString()?.Trim().Replace("USD", "").Replace("US$", "").Replace("$", "").Trim();
            if (decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out n)) return n;
        }
        if (el.ValueKind == JsonValueKind.Object)
            foreach (var key in new[] { "total", "amount", "value", "precio", "price" })
                if (Numero(Campo(el, key)) is decimal inner) return inner;
        return null;
    }
    public static IEnumerable<JsonElement> Lista(JsonElement root)
    {
        if (root.ValueKind == JsonValueKind.Object)
            foreach (var key in new[] { "data", "items", "results", "content", "habitaciones" })
                if (Campo(root, key).ValueKind == JsonValueKind.Array) { root = Campo(root, key); break; }
        if (root.ValueKind == JsonValueKind.Array)
            foreach (var el in root.EnumerateArray()) if (el.ValueKind == JsonValueKind.Object) yield return el.Clone();
    }
    public static JsonElement Datos(JsonElement root) => Campo(root, "data").ValueKind == JsonValueKind.Object ? Campo(root, "data") : root;
    public static int? Entero(JsonElement root, string key) => Numero(Campo(root, key)) is decimal n && n >= 0 && n <= int.MaxValue && n == decimal.Truncate(n) ? (int)n : null;
    public static string Dinero(decimal? amount, string currency = "USD") => amount.HasValue ? $"{currency} {amount.Value.ToString("0.00", CultureInfo.InvariantCulture)}" : "Precio no disponible";
    public static string? Foto(JsonElement root)
    {
        foreach (var key in new[] { "fotos", "photos", "imagenes", "galeriaFotos" })
            if (Campo(root, key) is var array && array.ValueKind == JsonValueKind.Array)
                foreach (var photo in array.EnumerateArray())
                {
                    var url = photo.ValueKind == JsonValueKind.String ? photo.GetString() : Texto(photo, "url");
                    if (EsHttps(url)) return url;
                }
        var direct = Texto(root, "imagen_url", "image_url", "foto_url");
        return EsHttps(direct) ? direct : null;
    }
    public static bool EsHttps(string? url) => Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps;
}

public sealed class ServicioModel
{
    [JsonExtensionData] public Dictionary<string, JsonElement> Campos { get; set; } = new();
    private JsonElement Root => MobileJson.Element(Campos);
    public string Id => JsonCampos.Texto(Root, "id", "_id", "alojamiento_id", "alojamientoId") ?? "";
    public string Titulo => JsonCampos.Texto(Root, "nombre", "name", "titulo") ?? "Alojamiento sin nombre";
    public string Ciudad => JsonCampos.Texto(Root, "destino", "ciudad", "city") ?? "";
    public string Direccion => JsonCampos.Texto(Root, "direccion") ?? "Dirección no informada";
    public string Descripcion => JsonCampos.Texto(Root, "descripcion") ?? "Descripción no informada";
    public decimal? Precio => JsonCampos.Numero(JsonCampos.Campo(Root, "precioPorNoche")) ?? JsonCampos.Numero(JsonCampos.Campo(Root, "precio_por_noche")) ?? JsonCampos.Numero(JsonCampos.Campo(Root, "price"));
    public string PrecioTexto => JsonCampos.Dinero(Precio) + (Precio.HasValue ? " / noche · base" : "");
    public string PrecioImporte => JsonCampos.Dinero(Precio);
    public string? FotoPrincipal => JsonCampos.Foto(Root);
    public bool SinFoto => FotoPrincipal is null;
}

public sealed record TipoHabitacion(string Codigo, string Nombre, int? Adultos, int? Ninos, int? Total, decimal? Precio, int? HorasCancelacion)
{
    // El puente existente selecciona este código; no se pueden vender otros sin cambiar el servidor.
    public bool Compatible => Codigo == "SUITE_DELUXE";
    public string Etiqueta => $"{Nombre} · {Adultos?.ToString() ?? "—"} adultos + {Ninos?.ToString() ?? "—"} niños/hab. · {JsonCampos.Dinero(Precio)} base";
    public static TipoHabitacion From(JsonElement el)
    {
        var plan = JsonCampos.Campo(el, "planesTarifa");
        JsonElement policy = default;
        if (plan.ValueKind == JsonValueKind.Array)
            foreach (var item in plan.EnumerateArray())
                if (JsonCampos.Campo(item, "esPlanPorDefecto").ValueKind == JsonValueKind.True) policy = JsonCampos.Campo(item, "politicaCancelacion");
        return new(JsonCampos.Texto(el, "codigo") ?? "", JsonCampos.Texto(el, "nombre") ?? "Tipo sin nombre", JsonCampos.Entero(el, "capacidadAdultos"), JsonCampos.Entero(el, "capacidadNinos"), JsonCampos.Entero(el, "habitacionesTotales"), JsonCampos.Numero(JsonCampos.Campo(el, "precioBaseNoche")), JsonCampos.Entero(policy, "horasLimiteCancelacion"));
    }
}

public sealed record ReservaModel(JsonElement Raw)
{
    private JsonElement Root => JsonCampos.Campo(Raw, "canonical").ValueKind == JsonValueKind.Object ? JsonCampos.Campo(Raw, "canonical") : Raw;
    public string Id => JsonCampos.Texto(Root, "orderId", "order_id") ?? JsonCampos.Texto(Raw, "order_id") ?? "";
    public string Codigo => JsonCampos.Texto(Root, "codigoReserva", "locator") ?? JsonCampos.Texto(Raw, "locator") ?? "";
    public string Estado => JsonCampos.Texto(Root, "estado", "status") ?? "Estado no informado";
    public string EstadoTexto => Estado switch { "CONFIRMED" => "Confirmada", "CHECKED_IN" => "En tu estancia", "CHECKED_OUT" => "Finalizada", "CANCELLED" => "Cancelada", "PENDING" => "Pendiente", _ => Estado };
    public string Hotel => JsonCampos.Texto(Root, "alojamientoNombre") ?? JsonCampos.Texto(JsonCampos.Campo(Raw, "accommodation_details"), "nombre") ?? "Alojamiento no informado";
    public string Entrada => JsonCampos.Texto(Root, "checkinFecha", "checkin") ?? "";
    public string Salida => JsonCampos.Texto(Root, "checkoutFecha", "checkout") ?? "";
    public int? Habitaciones => JsonCampos.Entero(Root, "cantidadHabitaciones");
    public int? Noches => JsonCampos.Entero(Root, "noches");
    public string Detalle => $"{Entrada} → {Salida}\n{Habitaciones?.ToString() ?? "—"} habitaciones · {Noches?.ToString() ?? "—"} noches\n{JsonCampos.Entero(JsonCampos.Campo(Root, "ocupantes"), "adultos")?.ToString() ?? "—"} adultos · {JsonCampos.Entero(JsonCampos.Campo(Root, "ocupantes"), "ninos")?.ToString() ?? "—"} niños";
    public string Total => JsonCampos.Dinero(JsonCampos.Numero(JsonCampos.Campo(Root, "total")), JsonCampos.Texto(Root, "currency") ?? "USD");
    public string Titular => JsonCampos.Texto(JsonCampos.Campo(Root, "huespedTitular"), "nombreCompleto") ?? "Titular no informado";
    public string Documento => JsonCampos.Texto(JsonCampos.Campo(Root, "huespedTitular"), "identificacion") ?? "Documento no informado";
    public string Tipo => JsonCampos.Texto(Root, "tipoHabitacion") ?? "Tipo no informado";
    public string Fiscal => JsonCampos.Campo(Root, "desgloseFiscal") is var f ? $"Subtotal: {JsonCampos.Dinero(JsonCampos.Numero(JsonCampos.Campo(f, "subtotal")))}\nIVA: {JsonCampos.Dinero(JsonCampos.Numero(JsonCampos.Campo(f, "ivaValor")))}\nTasa municipal: {JsonCampos.Dinero(JsonCampos.Numero(JsonCampos.Campo(f, "tasaMunicipal")))}" : "";
    public bool PermiteSolicitarCancelacion => !string.IsNullOrEmpty(Id) && Estado is "CONFIRMED" or "PENDING";
    public bool ReembolsoCompleto(DateTimeOffset now)
    {
        var p = JsonCampos.Campo(Root, "politicaCancelacionAplicable");
        return JsonCampos.Campo(p, "esReembolsable").ValueKind == JsonValueKind.True && DateTimeOffset.TryParse(JsonCampos.Texto(p, "reembolso100HastaFecha"), CultureInfo.InvariantCulture, DateTimeStyles.None, out var until) && now <= until;
    }
    public string Politica => ReembolsoCompleto(DateTimeOffset.UtcNow) ? "Dentro del plazo de reembolso completo según la reserva." : "Consulta la política de la reserva. La cancelación puede tener penalidad; el servidor determina el reembolso.";
}

public sealed record UserSession(string Token, string UserId, string Nombre, string Email, DateTimeOffset ExpiresAt);
public sealed record Estancia(string HotelId, string Checkin, string Checkout, int Habitaciones, int Adultos, int Ninos, int[] EdadesNinos);
public sealed record Titular(string Nombre, string Apellido, string TipoDocumento, string Documento, string Telefono);
public sealed record Quote(string ProductId, decimal Total, int Noches, string Politica, string Fingerprint);
public sealed record PurchaseAttempt(string UserId, string IdempotencyKey, string Fingerprint, JsonElement Payload, DateTimeOffset CreatedAt);
