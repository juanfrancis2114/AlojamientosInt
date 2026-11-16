param([ValidateSet('build','push','pull','save')][string]$Action='build',[string]$Namespace='kawsay-local',[string]$Tag='2.2.0',[string]$Docker='docker')
$ErrorActionPreference='Stop'
if($Namespace -notmatch '^[a-z0-9][a-z0-9_-]{1,60}$' -or $Tag -notmatch '^[a-zA-Z0-9_.-]{1,60}$'){throw 'Namespace o etiqueta inválidos'}
if(Test-Path -LiteralPath $Docker -PathType Leaf){$env:PATH=(Split-Path -Parent (Resolve-Path -LiteralPath $Docker).Path)+';'+$env:PATH}
$engine=& $Docker info --format '{{.OSType}}'
if($LASTEXITCODE -ne 0 -or $engine.Trim() -ne 'linux'){throw 'Docker Desktop debe estar encendido y usando Linux containers'}
$services=@('ms_catalog','ms_rooms','ms_inventory','ms_orders','ms_reception','ms_pricing','ms_housekeeping','ms_clients','gateway')
$images=@()
foreach($service in $services){
 $image="$Namespace/alojamientos-${service}:$Tag"
 $images+=$image
 if($Action -eq 'build') { & $Docker build --platform linux/amd64 --file microservices/Dockerfile --build-arg "SERVICE_NAME=$service" --tag $image . }
 elseif($Action -eq 'push'){ & $Docker push $image }
 elseif($Action -eq 'pull'){ & $Docker pull $image }
 if($LASTEXITCODE -ne 0){throw "Falló $Action de $service"}
}
if($Action -eq 'save'){
 New-Item -ItemType Directory -Force artifacts | Out-Null
 & $Docker image save --output artifacts/alojamientos-microservicios.tar @images
 if($LASTEXITCODE -ne 0){throw 'No se pudo exportar el archivo de imágenes'}
}
Write-Output "Operación $Action completada para siete microservicios y gateway."
