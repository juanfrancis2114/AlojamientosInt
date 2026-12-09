using Kawsay.Mobile.Core;
using QRCoder;
namespace SocioMobileApp.Views;
public partial class VoucherQrPage : ContentPage, IQueryAttributable
{
 private readonly ApiService api;
 private string? owner;
 public VoucherQrPage(ApiService api) { InitializeComponent(); this.api = api; }
 public void ApplyQueryAttributes(IDictionary<string, object> query)
 {
  if (!query.TryGetValue("reserva", out var value) || value is not ReservaModel order) return;
  BindingContext = order;
  owner = api.Session?.UserId;
  QrImage.IsVisible = !string.IsNullOrWhiteSpace(order.Codigo) && order.Estado is "CONFIRMED" or "CHECKED_IN";
  if (!QrImage.IsVisible) return;
  using var generator = new QRCodeGenerator();
  using var data = generator.CreateQrCode("BOOKING-RESERVA:" + order.Codigo, QRCodeGenerator.ECCLevel.Q);
  using var qr = new PngByteQRCode(data);
  var bytes = qr.GetGraphic(12);
  QrImage.Source = ImageSource.FromStream(() => new MemoryStream(bytes, writable: false));
 }
 protected override void OnAppearing()
 {
  base.OnAppearing();
  if (!api.IsLoggedIn || owner != api.Session?.UserId) { BindingContext = null; QrImage.Source = null; QrImage.IsVisible = false; Title = "Inicia sesión para ver tu reserva"; }
 }
 private async void Reservations(object? sender, EventArgs e) => await Shell.Current.GoToAsync("//reservas");
 private async void Catalog(object? sender, EventArgs e) => await Shell.Current.GoToAsync("//catalogo");
}
