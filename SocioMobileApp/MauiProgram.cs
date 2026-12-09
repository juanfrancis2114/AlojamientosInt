using Kawsay.Mobile.Core;
using SocioMobileApp.Services;
using SocioMobileApp.ViewModels;
using SocioMobileApp.Views;
namespace SocioMobileApp;
public static class MauiProgram
{
 public static MauiApp CreateMauiApp()
 {
  var builder = MauiApp.CreateBuilder();
  builder.UseMauiApp<App>().ConfigureFonts(f => { f.AddFont("OpenSans-Regular.ttf", "OpenSansRegular"); f.AddFont("OpenSans-Semibold.ttf", "OpenSansSemibold"); });
  builder.Services.AddSingleton<IPrivateStore, PrivateStore>();
  builder.Services.AddSingleton(new HttpClient(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = Timeout.InfiniteTimeSpan });
  builder.Services.AddSingleton<ApiService>();
  builder.Services.AddSingleton<AppShell>();
  builder.Services.AddTransient<CatalogoViewModel>(); builder.Services.AddTransient<CatalogoPage>();
  builder.Services.AddTransient<DetalleViewModel>(); builder.Services.AddTransient<DetallePage>();
  builder.Services.AddTransient<MisReservasViewModel>(); builder.Services.AddTransient<MisReservasPage>();
  builder.Services.AddTransient<LoginViewModel>(); builder.Services.AddTransient<LoginPage>();
  builder.Services.AddTransient<VoucherQrPage>();
  return builder.Build();
 }
}