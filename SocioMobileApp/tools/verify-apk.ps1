param([string]$Apk = (Join-Path $PSScriptRoot '..\delivery\Kawsay-Estancias-RDA3.apk'))
$ErrorActionPreference = 'Stop'
$mobileApkPath = [IO.Path]::GetFullPath($Apk)
$mobileSdkRoot = Join-Path $env:LOCALAPPDATA 'KawsayRda3'
$mobileBuildTools = Get-ChildItem -LiteralPath (Join-Path $mobileSdkRoot 'android-sdk\build-tools') -Directory | Sort-Object Name -Descending | Select-Object -First 1
if (-not $mobileBuildTools -or -not (Test-Path -LiteralPath $mobileApkPath)) { throw 'Falta el APK o el SDK Android. Ejecuta mobile.ps1 -Action Publish.' }
$mobileJava = Join-Path $mobileSdkRoot 'jdk\bin\java.exe'
$mobileSigner = Join-Path $mobileBuildTools.FullName 'lib\apksigner.jar'
& $mobileJava -jar $mobileSigner verify --verbose $mobileApkPath
if ($LASTEXITCODE -ne 0) { throw 'La firma del APK no es válida.' }
$mobileAapt = Join-Path $mobileBuildTools.FullName 'aapt.exe'
$mobileBadging = & $mobileAapt dump badging $mobileApkPath
if ($LASTEXITCODE -ne 0) { throw 'No se pudo leer el manifiesto Android.' }
$mobileXml = (& $mobileAapt dump xmltree $mobileApkPath AndroidManifest.xml) -join "`n"
if ($LASTEXITCODE -ne 0) { throw 'No se pudo inspeccionar el manifiesto Android.' }
$mobilePackageCorrect = ($mobileBadging -join "`n") -match "package: name='ec.kawsay.estancias.mobile'"
$mobileNoCleartext = $mobileXml -match 'android:usesCleartextTraffic[^\r\n]*0x0\b'
$mobileNoBackup = $mobileXml -match 'android:allowBackup[^\r\n]*0x0\b'
$mobileDebuggable = $mobileXml -match 'android:debuggable[^\r\n]*0xffffffff'
if (-not $mobilePackageCorrect -or -not $mobileNoCleartext -or -not $mobileNoBackup -or $mobileDebuggable) { throw 'El APK no cumple las opciones de publicación esperadas.' }
$mobileReport = [ordered]@{
 date=[DateTimeOffset]::UtcNow.ToString('o'); validSignature=$true;
 package='ec.kawsay.estancias.mobile'; cleartextAllowed=$false; backupsAllowed=$false;
 debuggable=$false; bytes=(Get-Item -LiteralPath $mobileApkPath).Length;
 sha256=(Get-FileHash -LiteralPath $mobileApkPath -Algorithm SHA256).Hash;
 physicalDeviceTested=$false; livePurchaseTested=$false
}
$mobileEvidence = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\evidence'))
New-Item -ItemType Directory -Force $mobileEvidence | Out-Null
$mobileReport | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $mobileEvidence 'apk-validation.json') -Encoding UTF8
$mobileReport | ConvertTo-Json
