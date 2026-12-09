'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const crypto = require('crypto');
const mobile = path.resolve(__dirname, '..');
const repo = path.resolve(mobile, '..');
const git = (...args) => cp.execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim();
const changes = git('diff','--name-only','HEAD').split(/\r?\n/).filter(Boolean);
const previousChanges = new Set(['scripts/deploy-microservices-azure.cjs','scripts/verify-rabbitmq.cjs']);
const migrationChanges = new Set(['.dockerignore','.vercelignore','scripts/containerapps-recovery.cjs','scripts/deploy-containerapps.cjs']);
const unexpected = changes.filter(p => !p.startsWith('SocioMobileApp/') && !previousChanges.has(p) && !migrationChanges.has(p));
const protectedPaths = ['src','frontend','microservices','contracts','supabase','package.json','package-lock.json','compose.microservices.yml','docker-compose.yml'];
const protectedChanges = git('diff','--name-only','HEAD','--',...protectedPaths);
if (unexpected.length || protectedChanges) throw Error('Cambios externos que requieren revisión: ' + [...unexpected,protectedChanges].join(', '));
const secrets = [];
const envPath = path.join(repo, '.env');
if (fs.existsSync(envPath)) for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
 const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
 if (match && /(TOKEN|SECRET|PASSWORD|API_KEY|DATABASE_URL|RABBITMQ_URL)/.test(match[1])) {
  const value = match[2].trim().replace(/^['"]|['"]$/g, '');
  if (value.length >= 16) secrets.push(value);
 }
}
const privatePath = path.join(repo,'artifacts','azure-microservices','private.json');
if (fs.existsSync(privatePath)) {
 const visit = value => { if (!value || typeof value !== 'object') return; for (const [key,item] of Object.entries(value)) { if (typeof item === 'string' && /secret|password|apikey|token|rabbitmqUrl/i.test(key) && item.length >= 16) secrets.push(item); else if (typeof item === 'object') visit(item); } };
 visit(JSON.parse(fs.readFileSync(privatePath,'utf8')));
}
let scanned = 0; const leaks = [];
function walk(dir) {
 for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
  if (['bin','obj','.vs','delivery'].includes(entry.name)) continue;
  const file = path.join(dir,entry.name);
  if (entry.isDirectory()) walk(file);
  else if (/\.(cs|csproj|xaml|xml|json|txt|md|ps1|cjs|svg)$/.test(file) && entry.name !== 'dotnet-install.ps1' && !entry.name.startsWith('local-')) {
   const content = fs.readFileSync(file,'utf8'); scanned++;
   if (secrets.some(secret => content.includes(secret))) leaks.push(path.relative(mobile,file));
  }
 }
}
walk(mobile);
if (leaks.length) throw Error('Posible credencial privada en: ' + leaks.join(', '));
const contractFiles = git('ls-files','contracts').split(/\r?\n/).filter(p => /\.(yaml|yml|json|proto)$/.test(p));
const hashes = Object.fromEntries(contractFiles.map(p => [p,crypto.createHash('sha256').update(fs.readFileSync(path.join(repo,p))).digest('hex')]));
const report = { date:new Date().toISOString(), head:git('rev-parse','HEAD'), backendUnchanged:true, protectedPaths, preexistingTrackedChanges:changes.filter(p=>previousChanges.has(p)), deploymentConfigurationChanges:changes.filter(p=>migrationChanges.has(p)), mobileSourceFilesScanned:scanned, privateSecretMatches:0, contracts:hashes, backendDeployment:changes.some(p=>migrationChanges.has(p)), databaseMigration:false };
fs.mkdirSync(path.join(mobile,'evidence'),{recursive:true});
fs.writeFileSync(path.join(mobile,'evidence','isolation.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({backendUnchanged:true,mobileSourceFilesScanned:scanned,privateSecretMatches:0,contractHashes:contractFiles.length}));
