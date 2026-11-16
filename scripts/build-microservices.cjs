// Compila solo el borde REST y validadores compartidos; los servicios son Node CJS.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const output='dist/modules/alojamientos';fs.mkdirSync(output,{recursive:true});
for(const name of ['canonical-contract','canonical-router']){
 const source=fs.readFileSync('src/modules/alojamientos/'+name+'.ts','utf8');
 const result=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2021,module:ts.ModuleKind.CommonJS,esModuleInterop:false},fileName:name+'.ts',reportDiagnostics:true});
 const errors=(result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);if(errors.length)throw Error(ts.formatDiagnosticsWithColorAndContext(errors,{getCurrentDirectory:()=>process.cwd(),getCanonicalFileName:f=>f,getNewLine:()=> '\n'}));
 fs.writeFileSync(path.join(output,name+'.js'),result.outputText);
}
console.log('Gateway y validadores canónicos compilados para las imágenes de microservicios.');
