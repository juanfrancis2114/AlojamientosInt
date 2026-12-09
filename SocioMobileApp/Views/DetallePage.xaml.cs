using SocioMobileApp.ViewModels;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.Views;
public partial class DetallePage : ContentPage, IQueryAttributable
{
 private readonly DetalleViewModel vm;
 public DetallePage(DetalleViewModel vm) { InitializeComponent(); BindingContext = this.vm = vm; }
 public void ApplyQueryAttributes(IDictionary<string, object> query) { if (query.TryGetValue("servicio", out var item) && item is ServicioModel service) vm.Servicio = service; }
 protected override async void OnAppearing() { base.OnAppearing(); await vm.LoadAsync(); }
 protected override void OnDisappearing() { vm.Stop(); base.OnDisappearing(); }
 private async void Reload(object? sender, EventArgs e) => await vm.LoadAsync(true);
}
