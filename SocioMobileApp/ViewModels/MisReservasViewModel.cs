using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.ViewModels;
public partial class MisReservasViewModel(ApiService api) : ObservableObject
{
 public ObservableCollection<ReservaModel> Reservas { get; } = new();
 [ObservableProperty] private string aviso = "";
 [ObservableProperty] private string mensajeVacio = "Cargando reservas…";
 [ObservableProperty] private bool cargando;
 [ObservableProperty] private bool isRefreshing;
 [ObservableProperty] private bool mutating;
 private IDispatcherTimer? timer;
 private CancellationTokenSource? lifetime;
 private readonly SemaphoreSlim loadGate = new(1, 1);
 private readonly ResponseEpoch epoch = new();
 private string? owner;
 public async Task StartAsync(IDispatcher dispatcher)
 {
  lifetime?.Dispose(); lifetime = new(); epoch.Advance();
  if (owner != api.Session?.UserId) { Reservas.Clear(); owner = api.Session?.UserId; }
  if (!api.IsLoggedIn) { Reservas.Clear(); MensajeVacio = "Inicia sesión para ver tus reservas."; return; }
  await LoadAsync(false);
  if (lifetime.IsCancellationRequested) return;
  timer ??= dispatcher.CreateTimer(); timer.Interval = TimeSpan.FromSeconds(12);
  timer.Tick -= Tick; timer.Tick += Tick; timer.Start();
 }
 public void Stop() { timer?.Stop(); lifetime?.Cancel(); epoch.Advance(); }
 private async void Tick(object? sender, EventArgs e) => await LoadAsync(true);
 private async Task LoadAsync(bool silent)
 {
  if (Mutating || !api.IsLoggedIn || lifetime?.IsCancellationRequested != false) return;
  if (silent) { if (!await loadGate.WaitAsync(0)) return; } else await loadGate.WaitAsync();
  if (Mutating || !api.IsLoggedIn || lifetime?.IsCancellationRequested != false) { loadGate.Release(); return; }
  var version = epoch.Current; if (!silent) Cargando = true;
  try {
   var items = await api.GetReservasAsync(lifetime.Token);
   if (!epoch.Accept(version)) return;
   Reservas.Clear(); foreach (var item in items) Reservas.Add(item);
   MensajeVacio = "Todavía no tienes reservas."; Aviso = "";
  }
  catch (OperationCanceledException) { }
  catch (ApiException e) { if (epoch.Accept(version)) { Aviso = e.Message; MensajeVacio = "No se pudieron cargar las reservas. Reintenta."; if (e.Status == 401) Reservas.Clear(); } }
  finally { Cargando = false; loadGate.Release(); }
 }
 [RelayCommand] private async Task RefreshAsync() { try { epoch.Advance(); await LoadAsync(false); } finally { IsRefreshing = false; } }
 [RelayCommand] private Task CuentaAsync() => Shell.Current.GoToAsync("//cuenta");
 [RelayCommand] private Task VoucherAsync(ReservaModel? order) => order is null ? Task.CompletedTask : Shell.Current.GoToAsync("voucher", new ShellNavigationQueryParameters { ["reserva"] = order });
 [RelayCommand(AllowConcurrentExecutions = false)] private async Task CancelarAsync(ReservaModel? order)
 {
  if (order is null || !order.PermiteSolicitarCancelacion || Mutating) return;
  if (!await Shell.Current.DisplayAlertAsync("Cancelar reserva", $"{order.Codigo}\n{order.Politica}\n¿Solicitar la cancelación? El importe reembolsable se determina en el servidor.", "Sí, cancelar", "Conservar")) return;
  epoch.Advance(); Mutating = true; Aviso = "";
  try {
   var result = await api.CancelAsync(order);
   var index = Reservas.IndexOf(order);
   if (index >= 0) Reservas[index] = result;
   Aviso = "Cancelación registrada.";
  }
  catch (ApiException e) { Aviso = e.Message; }
  catch { Aviso = "No se pudo guardar el intento de cancelación de forma segura."; }
  finally { Mutating = false; epoch.Advance(); }
  // La respuesta de una lectura anterior nunca puede sobrescribir la cancelación.
  await LoadAsync(false);
 }
}
