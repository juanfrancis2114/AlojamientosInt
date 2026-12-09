using SocioMobileApp.ViewModels;
namespace SocioMobileApp.Views;
public partial class LoginPage : ContentPage
{
 private readonly LoginViewModel vm;
 public LoginPage(LoginViewModel vm) { InitializeComponent(); BindingContext = this.vm = vm; }
 protected override void OnAppearing() { base.OnAppearing(); vm.Refresh(); }
 protected override void OnDisappearing() { vm.Password = ""; base.OnDisappearing(); }
}
