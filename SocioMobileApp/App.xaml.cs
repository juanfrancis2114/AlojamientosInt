namespace SocioMobileApp;
public partial class App : Application
{
 private readonly AppShell shell;
 public App(AppShell shell) { InitializeComponent(); UserAppTheme = AppTheme.Light; this.shell = shell; }
 protected override Window CreateWindow(IActivationState? activationState) => new(shell);
}
