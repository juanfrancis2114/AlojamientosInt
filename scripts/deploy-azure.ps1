param(
 [string]$AppName='kawsay-estancias-alo',
 [string]$AzureCli='az',
 [string]$Package='artifacts/kawsay-azure.zip',
 [switch]$ProvisionOnly
)
$ErrorActionPreference='Stop'
if ($AppName -notmatch '^[a-z0-9][a-z0-9-]{2,58}$') { throw 'Nombre de app inválido' }
function Invoke-Azure {
 param([string[]]$Arguments)
 & $AzureCli @Arguments
 if ($LASTEXITCODE -ne 0) { throw 'Azure CLI rechazó la operación anterior' }
}
# No imprime tokens ni valores de appsettings.
Invoke-Azure -Arguments @('account','show','--query','{name:name,state:state}','-o','json')
$resourceGroup='rg-'+$AppName
$plan='plan-'+$AppName
Invoke-Azure -Arguments @('provider','register','--namespace','Microsoft.Web','--wait')
Invoke-Azure -Arguments @('group','create','--name',$resourceGroup,'--location','brazilsouth','--output','none')
Invoke-Azure -Arguments @('appservice','plan','create','--name',$plan,'--resource-group',$resourceGroup,'--location','brazilsouth','--sku','B1','--is-linux','--output','none')
Invoke-Azure -Arguments @('webapp','create','--resource-group',$resourceGroup,'--plan',$plan,'--name',$AppName,'--runtime','NODE:22-lts','--output','none')
Invoke-Azure -Arguments @('webapp','config','set','--resource-group',$resourceGroup,'--name',$AppName,'--always-on','true','--startup-file','node dist/main.js','--output','none')
Invoke-Azure -Arguments @('webapp','update','--resource-group',$resourceGroup,'--name',$AppName,'--https-only','true','--output','none')
Invoke-Azure -Arguments @('webapp','config','appsettings','set','--resource-group',$resourceGroup,'--name',$AppName,'--settings',
 'WEBSITES_CONTAINER_START_TIME_LIMIT=600','SCM_DO_BUILD_DURING_DEPLOYMENT=false','ENABLE_ORYX_BUILD=false',
 'NODE_ENV=production','CANONICAL_API_ENABLED=true','STOCK_CHANNELS=rest,rabbitmq','EVENT_BUS_MODE=rabbitmq',
 'NODE_ID=NODE_ALO_KAWSAY','BOOKING_REST_STOCK_URL=https://booking-core-api.azurewebsites.net/api/v3/inventory/stock',
 'BOOKING_BASE_URL=https://booking-core-api.azurewebsites.net/api/v3',"APP_ORIGIN=https://$AppName.azurewebsites.net",'--output','none')
if ($ProvisionOnly) {
 Write-Output "Recursos preparados. Configura los secretos en el Portal para $AppName y vuelve a ejecutar sin -ProvisionOnly."
 return
}
# Solo nombres: sus valores nunca pasan por la salida de esta herramienta.
$namesJson = & $AzureCli webapp config appsettings list --resource-group $resourceGroup --name $AppName --query '[].name' -o json
if ($LASTEXITCODE -ne 0) { throw 'No se pudieron comprobar los nombres de secretos' }
$names = $namesJson | ConvertFrom-Json
foreach ($required in @('DATABASE_URL','DATABASE_SSL','JWT_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD','API_KEY','OAUTH_CLIENT_ID','OAUTH_CLIENT_SECRET','OAUTH_JWT_SECRET','RABBITMQ_URL')) {
 if ($required -notin $names) { throw "Falta configurar $required en el Portal de Azure" }
}
if (-not (Test-Path -LiteralPath $Package)) { throw 'Falta el ZIP precompilado' }
Invoke-Azure -Arguments @('webapp','deploy','--resource-group',$resourceGroup,'--name',$AppName,'--src-path',(Resolve-Path -LiteralPath $Package).Path,'--type','zip','--async','true','--output','none')
Write-Output "Despliegue enviado. Verificar: https://$AppName.azurewebsites.net/api/v2/alojamientos/health"
