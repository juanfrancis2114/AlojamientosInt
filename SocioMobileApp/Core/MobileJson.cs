using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;

namespace Kawsay.Mobile.Core;

// Metadatos generados: la versión Release no depende de reflexión eliminada por el enlazador Android.
[JsonSerializable(typeof(ServicioModel))]
[JsonSerializable(typeof(Dictionary<string, JsonElement>))]
[JsonSerializable(typeof(UserSession))]
[JsonSerializable(typeof(PurchaseAttempt))]
[JsonSerializable(typeof(Estancia))]
[JsonSerializable(typeof(BookingIntent))]
[JsonSerializable(typeof(LoginRequest))]
[JsonSerializable(typeof(AvailabilityRequest))]
[JsonSerializable(typeof(PreviewRequest))]
[JsonSerializable(typeof(PurchaseRequest))]
[JsonSerializable(typeof(EmptyRequest))]
[JsonSerializable(typeof(JsonElement))]
[JsonSourceGenerationOptions(DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
internal partial class MobileJsonContext : JsonSerializerContext { }

public static class MobileJson
{
    private static JsonTypeInfo Info(Type type) => MobileJsonContext.Default.GetTypeInfo(type) ?? throw new InvalidOperationException("Tipo JSON no registrado en el cliente móvil.");
    public static string Serialize(object value) => JsonSerializer.Serialize(value, Info(value.GetType()));
    public static JsonElement Element(object value) => JsonSerializer.SerializeToElement(value, Info(value.GetType()));
    public static T? Read<T>(JsonElement value) => JsonSerializer.Deserialize(value, (JsonTypeInfo<T>)Info(typeof(T)));
    public static T? Read<T>(string value) => JsonSerializer.Deserialize(value, (JsonTypeInfo<T>)Info(typeof(T)));
}

public sealed record LoginRequest([property: JsonPropertyName("email")] string Email, [property: JsonPropertyName("password")] string Password, [property: JsonPropertyName("name")] string? Name = null);
public sealed record GuestsRequest([property: JsonPropertyName("number_of_rooms")] int Rooms, [property: JsonPropertyName("number_of_adults")] int Adults, [property: JsonPropertyName("children")] int[] Children);
public sealed record AvailabilityRequest([property: JsonPropertyName("accommodation")] string Hotel, [property: JsonPropertyName("checkin")] string Checkin, [property: JsonPropertyName("checkout")] string Checkout, [property: JsonPropertyName("guests")] GuestsRequest Guests);
public sealed record PreviewRequest([property: JsonPropertyName("product_id")] string Product, [property: JsonPropertyName("accommodation_id")] string Hotel);
public sealed record HolderRequest([property: JsonPropertyName("first_name")] string Name, [property: JsonPropertyName("last_name")] string LastName, [property: JsonPropertyName("tipoDocumento")] string DocumentType, [property: JsonPropertyName("identificacion")] string Document, [property: JsonPropertyName("telefono")] string Phone);
public sealed record PurchaseRequest([property: JsonPropertyName("order_preview_id")] string Preview, [property: JsonPropertyName("customer_details")] HolderRequest Holder);
public sealed record BookingIntent(Estancia Stay, Titular Holder);
public sealed record EmptyRequest;
