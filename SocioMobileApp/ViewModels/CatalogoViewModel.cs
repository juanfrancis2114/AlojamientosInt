using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.ViewModels;
public partial class CatalogoViewModel(ApiService api) : ObservableObject
{
 public ObservableCollection<ServicioModel> Servicios { get; } = new();
 [ObservableProperty] private bool cargando;
 [ObservableProperty] private bool isRefreshing;
 [ObservableProperty] private string mensajeVacio = "Cargando alojamientos…";
 [ObservableProperty] private string aviso = "";
 [ObservableProperty] private string busqueda = "";
 [ObservableProperty] private string resultadoTexto = "Explora los alojamientos";
 private IReadOnlyList<ServicioModel> catalogo = Array.Empty<ServicioModel>();
 private string visibleSignature = "";
 partial void OnBusquedaChanged(string value) => AplicarFiltro();
 private void AplicarFiltro()
 {
  var query = Busqueda.Trim();
  var compare = System.Globalization.CultureInfo.GetCultureInfo("es").CompareInfo;
  var items = catalogo.Where(item => query.Length == 0 || compare.IndexOf(item.Titulo + " " + item.Ciudad, query, System.Globalization.CompareOptions.IgnoreCase | System.Globalization.CompareOptions.IgnoreNonSpace) >= 0).ToList();
  ResultadoTexto = items.Count == 1 ? "1 alojamiento para descubrir" : $"{items.Count} alojamientos para descubrir";
  MensajeVacio = query.Length > 0 ? "No encontramos alojamientos con esa búsqueda. Prueba otra ciudad o nombre." : "Todavía no hay alojamientos disponibles.";
  var signature = string.Join("\n", items.Select(item => $"{item.Id}|{item.Titulo}|{item.Ciudad}|{item.PrecioTexto}|{item.FotoPrincipal}"));
  if (signature == visibleSignature) return;
  visibleSignature = signature;
  Servicios.Clear(); foreach (var item in items) Servicios.Add(item);
 }
 private IDispatcherTimer? timer;
 private CancellationTokenSource? lifetime;
 private bool loading;
 private bool restored;
 private readonly ResponseEpoch epoch = new();
 [RelayCommand] private async Task RefreshCatalogoAsync() { try { await CargarAsync(false); } finally { IsRefreshing = false; } }
 private async Task CargarAsync(bool silent)
 {
  if (loading || lifetime?.IsCancellationRequested != false) return;
  loading = true; var version = epoch.Current;
  if (!silent) Cargando = true;
  try {
   var items = await api.GetCatalogoAsync(lifetime.Token);
   if (!epoch.Accept(version)) return;
   catalogo = items; AplicarFiltro(); Aviso = "";
  }
  catch (OperationCanceledException) { }
  catch (ApiException e) { if (epoch.Accept(version)) { Aviso = e.Message; MensajeVacio = "No se pudo cargar el catálogo. Pulsa Reintentar."; } }
  finally { loading = false; Cargando = false; }
 }
 public async Task IniciarAsync(IDispatcher dispatcher)
 {
  lifetime?.Dispose(); lifetime = new(); epoch.Advance();
  if (!restored) { restored = true; try { await api.RestoreSessionAsync(); } catch { Aviso = "No se pudo recuperar la sesión. Puedes iniciar sesión otra vez."; } }
  await CargarAsync(false);
  if (lifetime.IsCancellationRequested) return;
  timer ??= dispatcher.CreateTimer(); timer.Interval = TimeSpan.FromSeconds(12);
  timer.Tick -= Tick; timer.Tick += Tick; timer.Start();
 }
 public void Detener() { timer?.Stop(); lifetime?.Cancel(); epoch.Advance(); }
 private async void Tick(object? sender, EventArgs e) => await CargarAsync(true);
 [RelayCommand] private Task VerDetalleAsync(ServicioModel? item)
 {
  if (item is null) return Task.CompletedTask;
  if (string.IsNullOrWhiteSpace(item.Id)) { Aviso = "El alojamiento no informa un identificador. No se puede abrir el detalle."; return Task.CompletedTask; }
  return Shell.Current.GoToAsync("detalle", new ShellNavigationQueryParameters { ["servicio"] = item });
 }
 [RelayCommand] private Task MisReservasAsync() => Shell.Current.GoToAsync("//reservas");
 [RelayCommand] private Task CuentaAsync() => Shell.Current.GoToAsync("//cuenta");
}
