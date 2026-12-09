using System.Collections.ObjectModel;
using System.Globalization;
using System.Text.RegularExpressions;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.ViewModels;
public partial class DetalleViewModel(ApiService api) : ObservableObject
{
 [ObservableProperty] private ServicioModel? servicio;
 [ObservableProperty] private TipoHabitacion? tipo;
 [ObservableProperty] private DateTime entrada = HotelToday().AddDays(1);
 [ObservableProperty] private DateTime salida = HotelToday().AddDays(2);
 [ObservableProperty] private double habitaciones = 1;
 [ObservableProperty] private double adultos = 1;
 [ObservableProperty] private double ninos;
 [ObservableProperty] private string edades = "";
 [ObservableProperty] private string nombre = "";
 [ObservableProperty] private string apellido = "";
 [ObservableProperty] private string documento = "";
 [ObservableProperty] private string telefono = "";
 [ObservableProperty] private string tipoDocumento = "CEDULA";
 [ObservableProperty] private string aviso = "";
 [ObservableProperty] private string cotizacionTexto = "Consulta disponibilidad para conocer el total final.";
 [ObservableProperty] private bool busy;
 [ObservableProperty] private bool puedeReservar;
 [ObservableProperty] private bool pendiente;
 public ObservableCollection<TipoHabitacion> Tipos { get; } = new();
 // Enum exacto del contrato, no tipos de habitación inventados.
 public string[] Documentos { get; } = ["CEDULA", "RUC", "PASAPORTE"];
 public DateTime Hoy => HotelToday();
 public DateTime MinSalida => Entrada.AddDays(1);
 public string NochesTexto => $"{Math.Max(0, (Salida.Date - Entrada.Date).Days)} noches · {(int)Habitaciones} habitaciones";
 public bool Editable => !Busy && !Pendiente;
 private Quote? quote;
 private PurchaseAttempt? attempt;
 private CancellationTokenSource? lifetime;
 private long revision;
 private bool loaded;
 private List<TipoHabitacion> discoveredTypes = [];
 private string? holderOwner;
 public static DateTime HotelToday() => DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(-5)).Date;
 partial void OnBusyChanged(bool value) => OnPropertyChanged(nameof(Editable));
 partial void OnPendienteChanged(bool value) => OnPropertyChanged(nameof(Editable));
 partial void OnEntradaChanged(DateTime value) { if (Salida <= value) Salida = value.AddDays(1); OnPropertyChanged(nameof(MinSalida)); Changed(); }
 partial void OnSalidaChanged(DateTime value) => Changed();
 partial void OnHabitacionesChanged(double value) => Changed();
 partial void OnAdultosChanged(double value) => Changed();
 partial void OnNinosChanged(double value) => Changed();
 partial void OnEdadesChanged(string value) => Changed();
 partial void OnTipoChanged(TipoHabitacion? value) => Changed();
 private void Changed() { revision++; quote = null; PuedeReservar = false; CotizacionTexto = "Los datos cambiaron. Consulta disponibilidad."; OnPropertyChanged(nameof(NochesTexto)); }
 public void Stop() { lifetime?.Cancel(); revision++; }
 public async Task LoadAsync(bool force = false)
 {
  if (force) { loaded = false; Changed(); }
  lifetime?.Dispose(); lifetime = new(); Busy = true;
  if (holderOwner is not null && holderOwner != api.Session?.UserId) { Nombre = ""; Apellido = ""; Documento = ""; Telefono = ""; }
  holderOwner = api.Session?.UserId;
  try {
   if (!api.IsLoggedIn) { attempt = null; Pendiente = false; }
   else {
    attempt = await api.GetPendingAsync(); Pendiente = attempt is not null;
    if (Pendiente) Aviso = "Hay una compra pendiente de confirmar. El reintento conserva el cuerpo y la clave originales; revisa Mis Reservas antes de iniciar otra.";
   }
   if (!loaded && Servicio is not null) {
    Servicio = await api.GetDetalleAsync(Servicio.Id, lifetime.Token);
    var types = await api.GetTiposAsync(Servicio.Id, lifetime.Token);
    discoveredTypes = types.Where(t => t.Compatible && t.Total > 0).ToList();
    Tipos.Clear();
    loaded = true;
    if (discoveredTypes.Count == 0 && !Pendiente) Aviso = "No hay tipos vendibles mediante el acceso de clientes existente.";
   }
  }
  catch (OperationCanceledException) { }
  catch (ApiException e) { Aviso = e.Message; }
  catch { Aviso = "No se pudo recuperar el intento guardado de forma segura. Revisa Mis Reservas."; }
  finally { Busy = false; }
 }
 private Estancia BuildStay(bool requireSelection = true)
 {
  if (Servicio is null || string.IsNullOrEmpty(Servicio.Id)) throw new ApiException(422, "Alojamiento sin identificador.");
  var ages = string.IsNullOrWhiteSpace(Edades) ? Array.Empty<int>() : Edades.Split(',').Select(s => int.TryParse(s.Trim(), out var age) ? age : -1).ToArray();
  var stay = new Estancia(Servicio.Id, Entrada.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), Salida.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), (int)Habitaciones, (int)Adultos, (int)Ninos, ages);
  ApiService.ValidateStay(stay);
  var selectedType = Tipo ?? (requireSelection ? null : discoveredTypes.FirstOrDefault());
  if (selectedType is null || !selectedType.Compatible) throw new ApiException(422, "No hay un tipo de habitación compatible para reservar.");
  if (selectedType.Adultos is int a && stay.Adultos > a * stay.Habitaciones || selectedType.Ninos is int c && stay.Ninos > c * stay.Habitaciones || selectedType.Total is int total && stay.Habitaciones > total) throw new ApiException(422, "La cantidad supera la capacidad del tipo de habitación.");
  return stay;
 }
 [RelayCommand(AllowConcurrentExecutions = false)] private async Task ConsultarAsync()
 {
  if (Busy || Pendiente) return;
  Busy = true; Aviso = ""; PuedeReservar = false; var version = revision;
  try {
   var stay = BuildStay(requireSelection: false);
   var result = await api.ConsultarAsync(stay, lifetime?.Token ?? default);
   if (revision != version) return;
   Tipos.Clear(); Tipo = null;
   if (result is not null && discoveredTypes.FirstOrDefault() is { } availableType) { Tipos.Add(availableType); Tipo = availableType; }
   quote = result;
   CotizacionTexto = result is null ? "Sin disponibilidad para estas fechas y cantidades. Cambia la estancia y vuelve a consultar." : $"{JsonCampos.Dinero(result.Total)} · total final de {result.Noches} noches y {(int)Habitaciones} habitaciones.\n{result.Politica}\nEl precio incluye los cargos devueltos por el servidor. La cotización no retiene habitaciones.";
   PuedeReservar = result is not null;
  }
  catch (OperationCanceledException) { }
  catch (ApiException e) { Aviso = e.Message; }
  finally { Busy = false; }
 }
 [RelayCommand(AllowConcurrentExecutions = false)] private async Task ReservarAsync()
 {
  if (Busy || Pendiente || quote is null) return;
  if (!api.IsLoggedIn) { await Shell.Current.GoToAsync("login"); return; }
  Busy = true; Aviso = "";
  try {
   if (!Regex.IsMatch(Nombre.Trim(), @"^[\p{L}\p{M} '\-]{2,60}$") || !Regex.IsMatch(Apellido.Trim(), @"^[\p{L}\p{M} '\-]{2,60}$") || Documento.Trim().Length == 0 || Telefono.Trim().Length == 0) throw new ApiException(422, "Completa nombre, apellido, documento y teléfono del titular. El servidor valida el documento.");
   var stay = BuildStay();
   if (!await Shell.Current.DisplayAlertAsync("Confirmar reserva", $"{Servicio!.Titulo}\n{NochesTexto}\nTotal: {JsonCampos.Dinero(quote.Total)}\n{quote.Politica}\nTitular: {Nombre} {Apellido}", "Confirmar", "Volver")) return;
   attempt = await api.PrepareAsync(stay, new(Nombre, Apellido, TipoDocumento, Documento, Telefono), quote);
   Pendiente = true; PuedeReservar = false;
   await CompleteAsync();
  }
  catch (ApiException e) { Aviso = e.Message + (Pendiente ? " Usa Reintentar o consulta Mis Reservas." : ""); }
  catch { Aviso = "No se pudo completar de forma segura. Revisa Mis Reservas antes de reintentar."; }
  finally { Busy = false; }
 }
 private async Task CompleteAsync()
 {
  if (attempt is null) return;
  var result = await api.PurchaseAsync(attempt);
  attempt = null; Pendiente = false; quote = null; PuedeReservar = false;
  await Shell.Current.GoToAsync("voucher", new ShellNavigationQueryParameters { ["reserva"] = result });
 }
 [RelayCommand(AllowConcurrentExecutions = false)] private async Task ReintentarAsync()
 {
  if (Busy || attempt is null) return; Busy = true;
  try { await CompleteAsync(); }
  catch (ApiException e) { Aviso = e.Message; if (e.Status == 401) await Shell.Current.GoToAsync("login"); }
  catch { Aviso = "No se pudo recuperar la operación. Revisa Mis Reservas."; }
  finally { Busy = false; }
 }
 [RelayCommand] private Task CuentaAsync() => Shell.Current.GoToAsync("login");
 [RelayCommand] private Task MisReservasAsync() => Shell.Current.GoToAsync("//reservas");
 [RelayCommand] private async Task DescartarAsync()
 {
  if (Busy || !api.IsLoggedIn) return;
  if (!await Shell.Current.DisplayAlertAsync("Revisar antes de continuar", "Descarta este intento solo si ya comprobaste Mis Reservas y recepción confirmó que no quedó una compra procesándose. Descartarlo no cancela ninguna reserva.", "Ya lo comprobé", "Volver")) return;
  api.ClearRejectedAttempt(); attempt = null; Pendiente = false; Changed(); Aviso = "Intento local descartado. No se modificó ninguna reserva.";
 }
}
