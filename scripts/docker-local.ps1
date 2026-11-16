param([ValidateSet('up','down','status','verify')][string]$Action='status')
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$taskDocker=Get-Command docker -ErrorAction SilentlyContinue
if($taskDocker){$taskDockerPath=$taskDocker.Source}else{
  $taskDockerPath=Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'
  if(!(Test-Path -LiteralPath $taskDockerPath)){
    $taskDockerPath=Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'
  }
}
if(!(Test-Path -LiteralPath $taskDockerPath)){throw 'No se encuentra Docker Desktop. Instala Docker Desktop y abre el motor Linux.'}
$env:PATH=(Split-Path -Parent $taskDockerPath)+';'+$env:PATH
$taskEngine=& $taskDockerPath info --format '{{.OSType}}'
if($LASTEXITCODE -ne 0 -or $taskEngine.Trim() -ne 'linux'){throw 'Abre Docker Desktop con el motor Linux antes de continuar.'}
if($Action -eq 'up'){
  & node scripts/prepare-microservices.cjs
  if($LASTEXITCODE -ne 0){throw 'No se pudo preparar la configuracion privada.'}
}
if(!(Test-Path -LiteralPath '.env.microservices')){throw 'Ejecuta primero ./scripts/docker-local.ps1 up'}
$taskCompose=@('compose','--env-file','.env.microservices','-f','compose.microservices.yml')
switch($Action){
  'up' { & $taskDockerPath @taskCompose up -d --build --wait }
  'down' { & $taskDockerPath @taskCompose down }
  'status' { & $taskDockerPath @taskCompose ps }
  'verify' { $env:DOCKER_BIN=$taskDockerPath; & node scripts/verify-docker-microservices.cjs }
}
if($LASTEXITCODE -ne 0){throw "Fallo la operacion local: $Action"}
Write-Output 'Ejecucion local: este script no crea ni modifica recursos de Azure.'
