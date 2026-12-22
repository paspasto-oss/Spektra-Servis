const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
process.chdir(path.resolve(__dirname, '..'));
fs.rmSync('dist', {recursive:true,force:true}); fs.rmSync('.build', {recursive:true,force:true});
fs.mkdirSync('dist/assets', {recursive:true});
const compiler = fs.existsSync('node_modules/typescript/bin/tsc') ? [process.execPath, ['node_modules/typescript/bin/tsc']] : ['tsc', []];
function tsc(args) { cp.execFileSync(compiler[0], [...compiler[1], ...args], {stdio:'inherit'}); }
tsc(['--noEmit','--strict','--target','ES2022','--module','ESNext','--moduleResolution','bundler','--allowImportingTsExtensions','--lib','ES2022,DOM','supabase/functions/google-calendar/core.ts','supabase/functions/google-calendar/service.ts']);
tsc(['-p','tsconfig.json']);
// Tmavý režim sa odvodzuje zo styles.css, aby sa pri zmene vzhľadu nerozišiel.
fs.writeFileSync('public/styles-dark.css', require('./dark-theme.cjs').generate(fs.readFileSync('public/styles.css','utf8')));
// SPP: tmavý režim formulára; správa (.report/.page) ostáva svetlá ako dokument.
for(const file of ['public/spp-app.html','public/skusky-app.html']){const spp=fs.readFileSync(file,'utf8'),dark=require('./dark-theme.cjs').generate(spp.split('/*spektra-dark-start*/')[0].replace(/^[\s\S]*?<style>/,''),{exclude:'report|\\.page|preview|\\.kv|\\.rsec|\\.doc-|\\.rbox|\\.rtable|\\.signs|\\.sign-line|\\.legal-note|\\.meta|\\.example-'});
 fs.writeFileSync(file,spp.replace(/\/\*spektra-dark-start\*\/[\s\S]*?\/\*spektra-dark-end\*\//,()=>'/*spektra-dark-start*/\n'+dark+'/*spektra-dark-end*/'));}
fs.cpSync('public', 'dist', {recursive:true});
function walk(dir) { return fs.readdirSync(dir, {withFileTypes:true}).flatMap(x => x.isDirectory() ? walk(path.join(dir,x.name)) : [path.join(dir,x.name)]); }
fs.mkdirSync('dist/vendor', {recursive:true});
for (const name of ['pdf.mjs','pdf.worker.mjs']) fs.copyFileSync('node_modules/pdfjs-dist/build/'+name,'dist/vendor/'+name);
for (const dir of ['standard_fonts','cmaps']) fs.cpSync('node_modules/pdfjs-dist/'+dir,'dist/vendor/'+dir,{recursive:true});
fs.copyFileSync('node_modules/pdfjs-dist/LICENSE','dist/vendor/PDFJS-LICENSE.txt');
fs.copyFileSync('node_modules/@azure/msal-browser/lib/msal-browser.min.js','dist/vendor/msal-browser.min.js');
fs.copyFileSync('node_modules/@azure/msal-browser/lib/redirect-bridge/msal-redirect-bridge.min.js','dist/vendor/msal-redirect-bridge.min.js');
fs.copyFileSync('node_modules/@azure/msal-browser/LICENSE','dist/vendor/MSAL-LICENSE.txt');
fs.copyFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js','dist/vendor/supabase.js');
const files = walk('dist').map(f=> './'+path.relative('dist',f).replaceAll('\\','/'));
const hash = crypto.createHash('sha256'); for(const f of walk('dist').sort()) hash.update(fs.readFileSync(f));
const version = hash.digest('hex').slice(0,14);
fs.writeFileSync('dist/sw.js', `const CACHE='spektra-servis-${version}';\nconst FILES=${JSON.stringify(files)};\nconst URLS=FILES.map(f=>new URL(f,self.registration.scope).href);\nself.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(URLS))));\nself.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('spektra-servis-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));\nself.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting()});\nself.addEventListener('fetch',event=>{const req=event.request;const url=new URL(req.url);if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return;if((url.pathname.endsWith('/onedrive-callback.html')||url.pathname.endsWith('/google-callback.html'))){event.respondWith(fetch(req));return;}if(URLS.includes(url.href)){event.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(cached=>cached||fetch(req)));return;}if(req.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match(new URL('./index.html',self.registration.scope).href)).then(cached=>cached||fetch(req)));}});\n`);
// A self-contained file for trying the application without an install or CDN.
tsc(['-p','tsconfig.json','--module','commonjs','--moduleResolution','node','--outDir','.build']);
const modules = walk('.build').filter(f=>f.endsWith('.js')).map(f=>JSON.stringify(path.relative('.build',f).replaceAll('\\','/'))+':function(require,module,exports){\n'+fs.readFileSync(f,'utf8')+'\n}');
const bundle = `(function(){'use strict';const modules={${modules.join(',\n')}};const cache={};function load(id){if(cache[id])return cache[id].exports;if(!modules[id])throw new Error('Module '+id);const module={exports:{}};cache[id]=module;function require(request){const parts=id.split('/');parts.pop();for(const p of request.split('/')){if(p==='.'||p==='')continue;if(p==='..')parts.pop();else parts.push(p);}return load(parts.join('/'));}modules[id](require,module,module.exports);return module.exports;}load('app.js');})();`;
let html=fs.readFileSync('public/index.html','utf8');
html=html.replace('<link rel="manifest" href="./manifest.webmanifest">','').replace('<link rel="icon" href="./icon.svg" type="image/svg+xml">','').replace('<link rel="stylesheet" href="./styles.css">',()=>'<style>'+ fs.readFileSync('public/styles.css','utf8')+'</style>').replace('<link rel="stylesheet" href="./styles-dark.css">',()=>'<style>'+ fs.readFileSync('public/styles-dark.css','utf8')+'</style>');
html=html.replace('<script type="module" src="./assets/app.js"></script>',()=>'<script>'+ bundle.replace(/<\/script/gi,'<\\/script')+'</script>');
fs.writeFileSync('Spektra-Servis.html',html);
console.log('Built dist/ + Spektra-Servis.html; cache '+version);
