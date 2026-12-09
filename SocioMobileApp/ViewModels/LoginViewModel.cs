using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Kawsay.Mobile.Core;
namespace SocioMobileApp.ViewModels;
public partial class LoginViewModel(ApiService api) : ObservableObject
{
 [ObservableProperty] private string email = "";
 [ObservableProperty] private string password = "";
 [ObservableProperty] private string nombre = "";
 [ObservableProperty] private bool registrar;
 [ObservableProperty] private bool busy;
 [ObservableProperty] private string error = "";
 [ObservableProperty] private string cuenta = "";
 [ObservableProperty] private bool hasSession;
 public void Refresh() { HasSession = api.IsLoggedIn; Cuenta = api.IsLoggedIn ? $"{api.Session!.Nombre}\n{api.Session.Email}" : "Usa tu cuenta de huésped de Kawsay Estancias."; }
 [RelayCommand(AllowConcurrentExecutions = false)] private async Task EntrarAsync()
 {
  if (Busy) return;
  Busy = true; Error = "";
  try {
   if (Password.Length is < 10 or > 128 || !Email.Contains('@') || (Registrar && Nombre.Trim().Length < 2)) { Error = "Revisa el correo, la contraseña (10 a 128 caracteres) y el nombre si creas una cuenta."; return; }
   await api.LoginAsync(Email, Password, Registrar ? Nombre : null);
   Password = ""; Refresh(); await Shell.Current.GoToAsync(Shell.Current.Navigation.NavigationStack.Count > 1 ? ".." : "//reservas");
  }
  catch (ApiException e) { Error = e.Message; }
  catch { Error = "No se pudo guardar la sesión segura. Reintenta."; }
  finally { Busy = false; }
 }
 [RelayCommand(AllowConcurrentExecutions = false)] private async Task SalirAsync()
 {
  if (Busy) return;
  Busy = true;
  try { await api.LogoutAsync(); Error = "Sesión cerrada en este dispositivo."; }
  catch (ApiException) { Error = "La sesión local se cerró. No se pudo revocar en el servidor; vencerá en una hora."; }
  finally { Password = ""; Busy = false; Refresh(); }
 }
}
