using Kawsay.Mobile.Core;
namespace SocioMobileApp.Services;
public sealed class PrivateStore : IPrivateStore
{
 public Task<string?> GetAsync(string key) => SecureStorage.Default.GetAsync(key);
 public Task SetAsync(string key, string value) => SecureStorage.Default.SetAsync(key, value);
 public void Remove(string key) => SecureStorage.Default.Remove(key);
}