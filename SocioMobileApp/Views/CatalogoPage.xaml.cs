using SocioMobileApp.ViewModels;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.Views;
public partial class CatalogoPage : ContentPage
{
 private readonly CatalogoViewModel vm;
 public CatalogoPage(CatalogoViewModel vm) { InitializeComponent(); BindingContext = this.vm = vm; }
 protected override async void OnAppearing() { base.OnAppearing(); ListaCatalogo.SelectedItem = null; await vm.IniciarAsync(Dispatcher); }
 protected override void OnDisappearing() { vm.Detener(); base.OnDisappearing(); }
 private async void Selected(object? sender, SelectionChangedEventArgs e) { if (e.CurrentSelection.FirstOrDefault() is ServicioModel item) await vm.VerDetalleCommand.ExecuteAsync(item); }
 private void Search(object? sender, EventArgs e) => (sender as SearchBar)?.Unfocus();
}
