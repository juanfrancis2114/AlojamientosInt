const {fail}=require('./shared.cjs');
module.exports=value=>{
 if(value===undefined)return undefined;
 if(!value||!Number.isFinite(value.latitud)||!Number.isFinite(value.longitud)||Math.abs(value.latitud)>90||Math.abs(value.longitud)>180)fail(400,'VALIDATION_FAILED','Coordenadas invalidas');
 return {latitud:value.latitud,longitud:value.longitud};
};
