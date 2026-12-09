namespace SocioMobileApp;
public partial class AppShell : Shell
{
 public AppShell(Views.CatalogoPage catalogo, Views.MisReservasPage reservas, Views.LoginPage cuenta)
 {
  InitializeComponent(); CatalogoRoot.Content = catalogo; ReservasRoot.Content = reservas; CuentaRoot.Content = cuenta;
  Routing.RegisterRoute("detalle", typeof(Views.DetallePage));
  Routing.RegisterRoute("misreservas", typeof(Views.MisReservasPage));
  Routing.RegisterRoute("voucher", typeof(Views.VoucherQrPage));
  Routing.RegisterRoute("login", typeof(Views.LoginPage));
 }
}
