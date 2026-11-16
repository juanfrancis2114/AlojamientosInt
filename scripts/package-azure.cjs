// Precompilado y dependencias de producción en staging; no toca node_modules de desarrollo.
const fs=require('node:fs');const path=require('node:path');const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),stage=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'artifacts','azure-stage-'+Date.now());
if(!stage.startsWith(path.join(root,'artifacts')+path.sep)||!/^azure-stage-\d+$/.test(path.basename(stage)))throw Error('Staging fuera del directorio permitido');
if(!fs.existsSync(path.join(root,'dist/main.js')))throw Error('Ejecuta npm run build primero');
fs.mkdirSync(stage,{recursive:true});
if(!process.argv[2]){
for(const file of ['dist','public','contracts','resources','certificates','package.json','package-lock.json']){
 const source=path.join(root,file);if(fs.existsSync(source))fs.cpSync(source,path.join(stage,file),{recursive:true});
}
const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'));
for(const [name,entry]of Object.entries(lock.packages)){
 if(!name||entry.dev||!name.startsWith('node_modules/'))continue;
 const source=path.join(root,name);if(!fs.existsSync(source)){if(entry.optional)continue;throw Error('Dependencia ausente: '+name);}
 fs.cpSync(source,path.join(stage,name),{recursive:true,filter:item=>item===source||!path.relative(source,item).split(path.sep).includes('node_modules')});
}
}
const npm=process.platform==='win32'?'npm.cmd':'npm';
const pruned=spawnSync(npm,['prune','--omit=dev','--ignore-scripts','--offline','--no-audit','--no-fund'],{cwd:stage,shell:process.platform==='win32',encoding:'utf8'});
if(pruned.status!==0)throw Error('No se pudo verificar/prunar staging: '+pruned.stderr);
fs.writeFileSync(path.join(root,'artifacts/azure-stage-path.txt'),stage);
console.log('Staging Azure preparado: '+stage);
console.log('Crear ZIP: python scripts/package-azure.py "'+stage+'" artifacts/kawsay-azure.zip');
