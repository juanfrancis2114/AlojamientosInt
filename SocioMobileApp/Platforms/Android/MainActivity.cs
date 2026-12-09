using Android.App;
using Android.Content.PM;
using Android.OS;

namespace SocioMobileApp;

[Activity(Theme = "@style/Maui.SplashTheme", MainLauncher = true, LaunchMode = LaunchMode.SingleTop, ConfigurationChanges = ConfigChanges.ScreenSize | ConfigChanges.Orientation | ConfigChanges.UiMode | ConfigChanges.ScreenLayout | ConfigChanges.SmallestScreenSize | ConfigChanges.Density)]
public class MainActivity : MauiAppCompatActivity
{
 protected override void OnCreate(Bundle? savedInstanceState)
 {
  base.OnCreate(savedInstanceState);
  if (Window?.DecorView is { } view)
  {
   var controller = AndroidX.Core.View.WindowCompat.GetInsetsController(Window, view);
   if (controller is not null)
   {
    controller.AppearanceLightStatusBars = true;
    controller.AppearanceLightNavigationBars = true;
   }
  }
 }
}
