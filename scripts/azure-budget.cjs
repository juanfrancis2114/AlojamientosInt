// Consulta pública de precios, sin crear recursos ni utilizar credenciales Azure.
(async()=>{
 const url=new URL('https://prices.azure.com/api/retail/prices');
 url.searchParams.set('$filter',"armRegionName eq 'brazilsouth' and serviceName eq 'Azure App Service' and skuName eq 'B1'");
 const response=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Precio no disponible');
 const result=await response.json();
 if(!result.Items?.length)throw Error('No se encontraron tarifas B1 en esta consulta');
 for(const item of result.Items.filter(i=>i.type==='Consumption'))console.log(JSON.stringify({product:item.productName,sku:item.skuName,meter:item.meterName,currency:item.currencyCode,hourly:item.retailPrice,unit:item.unitOfMeasure,day:item.retailPrice*24,week:item.retailPrice*168,month730h:item.retailPrice*730}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
