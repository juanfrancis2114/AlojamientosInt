using SocioMobileApp.ViewModels;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.Views;
public partial class MisReservasPage : ContentPage
{
 private readonly MisReservasViewModel vm;
 public MisReservasPage(MisReservasViewModel vm) { InitializeComponent(); BindingContext = this.vm = vm; }
 protected override async void OnAppearing() { base.OnAppearing(); await vm.StartAsync(Dispatcher); }
 protected override void OnDisappearing() { vm.Stop(); base.OnDisappearing(); }
 private async void Voucher(object? sender, EventArgs e) { if ((sender as BindableObject)?.BindingContext is ReservaModel r) await vm.VoucherCommand.ExecuteAsync(r); }
 private async void Cancel(object? sender, EventArgs e) { if ((sender as BindableObject)?.BindingContext is ReservaModel r) await vm.CancelarCommand.ExecuteAsync(r); }
}
