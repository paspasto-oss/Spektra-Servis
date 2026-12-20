const {test}=require('node:test');const a=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const {generate,darken}=require('../tools/dark-theme.cjs');const root=path.resolve(__dirname,'..');
test('dark palette darkens surfaces, lightens text and keeps brand colours',()=>{
 a.ok(parseInt(darken('#ffffff','surface').slice(1,3),16)<60);
 a.ok(parseInt(darken('#173247','text').slice(1,3),16)>180);
 a.equal(darken('#c20000','surface'),null);a.equal(darken('white','text'),null);
 const css=generate('.card{background:#fff;color:#173247}.report{background:#fff}@media print{.x{color:#000}}',{exclude:'report'});
 a.match(css,/:where\(html\[data-theme="dark"\]\) \.card\{background:#[0-9a-f]{6};color:#[0-9a-f]{6}\}/);
 a.doesNotMatch(css,/\.report|\.x/);a.match(css,/^\/\*[^*]*\*\/\n@media screen\{/);
});
test('generated dark styles are current and documents stay light',()=>{
 a.equal(fs.readFileSync(path.join(root,'public/styles-dark.css'),'utf8'),generate(fs.readFileSync(path.join(root,'public/styles.css'),'utf8')));
 const spp=fs.readFileSync(path.join(root,'public/spp-app.html'),'utf8');const block=spp.split('/*spektra-dark-start*/')[1].split('/*spektra-dark-end*/')[0];
 a.ok(block.includes('html[data-theme="dark"]'));a.doesNotMatch(block,/\.report|\.page\b/);
 a.match(fs.readFileSync(path.join(root,'public/index.html'),'utf8'),/styles-dark\.css/);
});
test('appearance switch offers light, dark and system',()=>{
 const {themeSwitch}=require('../.build/modules/navigation.js');const h=themeSwitch('dark');
 for(const v of ['light','dark','auto'])a.ok(h.includes('data-theme-choice="'+v+'"'));a.ok(h.includes('aria-pressed="true"'));
});
