param(
 [ValidateSet('Build','Publish','Test')][string]$Action = 'Build',
 [switch]$Live,
 [ValidateSet('android-arm64','android-x64')][string]$Architecture = 'android-arm64'
)
$ErrorActionPreference = 'Stop'
$mobileRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$mobileSdkRoot = Join-Path $env:LOCALAPPDATA 'KawsayRda3'
$mobileDotnet = Join-Path $mobileSdkRoot 'dotnet\dotnet.exe'
if (-not (Test-Path -LiteralPath $mobileDotnet)) {
 $mobileCommand = Get-Command dotnet -ErrorAction SilentlyContinue
 if (-not $mobileCommand) { throw 'Instala .NET 10 y maui-android. Consulta README.txt.' }
 $mobileDotnet = $mobileCommand.Source
}
$mobilePreviousLocation = Get-Location
try {
 Set-Location -LiteralPath $mobileRoot
 New-Item -ItemType Directory -Force evidence | Out-Null
 if ($Action -eq 'Test') {
  $mobileArguments = @('run','-c','Release','--project','Tests\Kawsay.Mobile.Tests.csproj')
  if ($Live) { $mobileArguments += @('--','--live') }
 } else {
  $mobileArguments = @($Action.ToLowerInvariant(),'SocioMobileApp.csproj','-f','net10.0-android','-r',$Architecture,'--nologo')
  $mobileAndroid = Join-Path $mobileSdkRoot 'android-sdk'
  $mobileJava = Join-Path $mobileSdkRoot 'jdk'
  if (Test-Path -LiteralPath $mobileAndroid) { $mobileArguments += "-p:AndroidSdkDirectory=$mobileAndroid" }
  if (Test-Path -LiteralPath $mobileJava) { $mobileArguments += "-p:JavaSdkDirectory=$mobileJava" }
  if ($Action -eq 'Publish') { $mobileArguments += @('-c','Release','-p:AndroidPackageFormats=apk') }
 }
 & $mobileDotnet @mobileArguments 2>&1 | Tee-Object -FilePath "evidence/local-$($Action.ToLowerInvariant()).log"
 $mobileExitCode = $LASTEXITCODE
 $mobileReport = [ordered]@{ date=[DateTimeOffset]::UtcNow.ToString('o'); action=$Action; exitCode=$mobileExitCode; architecture=$Architecture; backendDeployment=$false }
 if ($mobileExitCode -ne 0) { $mobileReport | ConvertTo-Json | Set-Content "evidence/$($Action.ToLowerInvariant()).json" -Encoding UTF8; throw "La verificación $Action falló: $mobileExitCode" }
 if ($Action -eq 'Publish') {
  $mobileApkRoot = Join-Path $mobileRoot "bin\Release\net10.0-android\$Architecture\publish"
  $mobileApk = Get-ChildItem -LiteralPath $mobileApkRoot -Filter '*-Signed.apk' -File | Select-Object -First 1
  if (-not $mobileApk) { throw 'No se generó el APK firmado.' }
  New-Item -ItemType Directory -Force delivery | Out-Null
  $mobileDelivery = Join-Path $mobileRoot "delivery\Kawsay-Estancias-RDA3-$Architecture.apk"
  Copy-Item -LiteralPath $mobileApk.FullName -Destination $mobileDelivery -Force
  $mobileReport.apk = "delivery/Kawsay-Estancias-RDA3-$Architecture.apk"
  $mobileReport.sha256 = (Get-FileHash -LiteralPath $mobileDelivery -Algorithm SHA256).Hash
  if ($Architecture -eq 'android-arm64') { Copy-Item -LiteralPath $mobileDelivery -Destination (Join-Path $mobileRoot 'delivery\Kawsay-Estancias-RDA3.apk') -Force }
 }
 $mobileReport | ConvertTo-Json | Set-Content "evidence/$($Action.ToLowerInvariant()).json" -Encoding UTF8
} finally { Set-Location -LiteralPath $mobilePreviousLocation }
