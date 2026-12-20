const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
function screen(){const html=fs.readFileSync('public/spp-app.html','utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];

const header=html.split('<script>')[0],ids=new Map(),fields=[],outputs=new Map(),docEvents={},winEvents={},sent=[],alerts=[],printed=[];
function node(attrs='',tag='input',body=''){
 const at=n=>attrs.match(new RegExp('(?:^|\\s)'+n+'="([^"]*)"'))?.[1]||'';
 const n={id:at('id'),dataset:{},type:at('type'),defaultValue:at('value'),value:at('value'),checked:/ checked/.test(attrs),defaultChecked:/ checked/.test(attrs),hidden:false,disabled:false,innerHTML:'',textContent:'',width:600,height:280,clientWidth:300,listeners:{},classList:{toggle(){}},addEventListener(k,v){this.listeners[k]=v},getContext(){return {clearRect(){},drawImage(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}}},getBoundingClientRect(){return {left:0,top:0,width:300,height:140}},toDataURL(){return 'data:image/png;base64,abc'},setPointerCapture(){},matches(s){return s.includes('[data-field]')&&!!this.dataset.field||s.includes('#customer-select')&&this.id==='customer-select'}};
 for(const m of attrs.matchAll(/data-([\w-]+)="([^"]*)"/g))n.dataset[m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=m[2];
 if(tag==='textarea')n.value=n.defaultValue=body;
 if(tag==='select'){const m=body.match(/<option(?: value="([^"]*)")?[^>]*>([^<]*)/);n.value=n.defaultValue=m?(m[1]??m[2]):'';}
 if(n.id)ids.set(n.id,n);if(n.dataset.field)fields.push(n);if(n.dataset.output)outputs.set(n.dataset.output,n);return n;
}
for(const m of header.matchAll(/<(select|textarea)\b([^>]*)>([\s\S]*?)<\/\1>/g))node(m[2],m[1],m[3]);
for(const m of header.matchAll(/<input\b([^>]*)>/g))node(m[1],'input');
for(const m of header.matchAll(/id="([^"]+)"/g))if(!ids.has(m[1])){const n=node();n.id=m[1];ids.set(n.id,n);}
const tabs=[...header.matchAll(/<button\b([^>]*data-tab="[^"]+"[^>]*)>/g)].map(m=>node(m[1],'button'));
for(let i=0;i<8;i++)node('data-field="safe'+i+'"','select','<option>Neoverené</option>');
const views=[...header.matchAll(/<section id="([^"]+)" class="view/g)].map(m=>ids.get(m[1]));
const clears=[node('data-target="tech-sign"','button'),node('data-target="customer-sign"','button')];
const document={querySelector(s){if(s.startsWith('#'))return ids.get(s.slice(1));let m=s.match(/^\[data-(field|output)(?:="([^"]+)"|=([^\]]+))\]$/);if(m)return m[1]==='field'?fields.find(x=>x.dataset.field===(m[2]||m[3])):outputs.get(m[2]||m[3]);throw Error('Selector '+s)},querySelectorAll(s){if(s==='[data-field]')return fields;if(s==='.tabs button')return tabs;if(s==='.view')return views;if(s==='.clear-sign')return clears;throw Error('Selectors '+s)},addEventListener(k,v){docEvents[k]=v},createElement(){return {click(){}}}};
const parent={postMessage(m){sent.push(JSON.parse(JSON.stringify(m)))}},window={addEventListener(k,v){winEvents[k]=v},print(){printed.push(ids.get('printable').innerHTML)}},location={origin:'https://spp.test'},crypto={randomUUID:()=> 'report-'+Math.random().toString(36).slice(2)};
new Function('document','window','parent','location','crypto','Image','alert','confirm','Blob','URL','setTimeout',script)(document,window,parent,location,crypto,class{},m=>alerts.push(m),()=>true,class{},{},()=>{});
const deliver=m=>winEvents.message({origin:location.origin,source:parent,data:m});
const el=id=>ids.get(id),field=name=>fields.find(x=>x.dataset.field===name);
return {deliver,el,field,sent,alerts,tabs,docEvents,fields,printed};

}

test('SPP database opens, saves incomplete drafts and reopens saved fields after reload',()=>{
 const h=screen();h.deliver({type:'spp-state',customers:[],reports:[],settings:{}});
 assert.equal(h.el('archive-count').textContent,'Zobrazené 0 z 0 správ');
 h.el('new').onclick();h.field('scope').value='Rozpracované potrubie';h.docEvents.input({target:h.field('scope')});h.el('save').onclick();
 const request=h.sent.at(-1),report={...request.report,updatedAt:'2026-10-28T12:00:00Z'};
 assert.equal(request.type,'spp-save');assert.equal(report.state,'draft');assert.equal(report.customerName,'');
 h.deliver({type:'spp-state',customers:[],reports:[report],settings:{}});
 h.deliver({type:'spp-saved',id:report.id,customerId:'',updatedAt:report.updatedAt});
 assert.equal(h.el('save').disabled,false);assert.match(h.el('archive-list').innerHTML,/Pokračovať/);
 h.field('scope').value='Ďalšia úprava';h.docEvents.input({target:h.field('scope')});
 h.deliver({type:'spp-state',customers:[],reports:[report],settings:{}});
 assert.equal(h.field('scope').value,'Ďalšia úprava');
 h.field('state').value='issued';h.el('save').onclick();assert.equal(h.alerts.length,1);
 const next=screen();next.deliver({type:'spp-state',customers:[],reports:[report],settings:{}});
 next.el('archive-list').onclick({target:{closest:()=>({dataset:{open:report.id}})}});
 assert.equal(next.field('scope').value,'Rozpracované potrubie');
 next.el('save').onclick();assert.equal(next.sent.at(-1).expectedUpdatedAt,report.updatedAt);
});

function change(h,key,value){const el=h.field(key);if(el.type==='checkbox')el.checked=value;else el.value=value;el.listeners.input?.();h.docEvents.input({target:el});}
function start(){const h=screen();h.deliver({type:'spp-state',customers:[],reports:[],settings:{}});h.el('new').onclick();return h;}
test('New SPP report prefills the standard passed NTL test and follows the volume preset',()=>{
 const h=start();
 assert.equal(h.field('strengthPressure').value,'5');assert.equal(h.field('tightPressure').value,'2');assert.equal(h.field('strengthMinutes').value,'15');
 assert.equal(h.field('strengthStart').value,'5');assert.equal(h.field('strengthEnd').value,'5');assert.equal(h.field('tightStart').value,'2');assert.equal(h.field('tightEnd').value,'2');
 assert.equal(h.field('strengthAssessment').value,'Vyhovela');assert.equal(h.field('tightAssessment').value,'Vyhovela');assert.equal(h.field('strengthDeformation').value,'none');
 assert.equal(h.field('conclusion').value,'Z hľadiska bezpečnosti spôsobilé ďalšej prevádzky.');assert.equal(h.field('defectStatus').value,'none');
 assert.equal(h.field('pressureBasisConfirmed').checked,true);assert.equal(h.field('standardTest').checked,true);
 assert.equal(h.field('strengthStartTime').value,'','the start time is entered by the RT');
 change(h,'strengthStartTime','09:15');assert.equal(h.field('strengthEndTime').value,'09:30');assert.equal(h.field('tightStartTime').value,'09:45');assert.equal(h.field('tightEndTime').value,'10:00');
 change(h,'mop','2');change(h,'operatingPressure','2');change(h,'volume','51');
 assert.equal(h.field('strengthMinutes').value,'30');assert.equal(h.field('strengthEndTime').value,'09:45');assert.equal(h.field('strengthStart').value,'5');
 change(h,'mop','3');assert.equal(h.field('strengthPressure').value,'7.5');assert.equal(h.field('strengthStart').value,'7.5');assert.equal(h.field('strengthEnd').value,'7.5');
});
test('Edited readings are not overwritten by preset and a copy gets a fresh standard test',()=>{
 const h=start();change(h,'mop','2');change(h,'operatingPressure','2');change(h,'volume','50');change(h,'strengthEnd','4.99');
 assert.equal(h.field('standardTest').checked,false);
 h.el('apply-pressure-preset').onclick();assert.match(h.alerts.at(-1),/už zaznamenanú/);assert.equal(h.field('strengthEnd').value,'4.99');
 change(h,'strengthStartTime','08:00');h.el('duplicate').onclick();
 assert.equal(h.field('strengthEnd').value,'5');assert.equal(h.field('strengthStartTime').value,'');assert.equal(h.field('standardTest').checked,true);
});
test('Legacy reports preserve saved 600/6 kPa and 180-minute measurements on load',()=>{
 const h=screen(),report={id:'legacy',reportNo:'RS-2026-7',inspectionDate:'2026-11-01',state:'draft',updatedAt:'2026-11-01T12:00:00Z',payload:JSON.stringify({strengthPressure:'600',tightPressure:'6',strengthMinutes:'180',tightMinutes:'180',strengthStart:'600',strengthEnd:'600'})};
 h.deliver({type:'spp-state',customers:[],reports:[report],settings:{}});h.el('archive-list').onclick({target:{closest:()=>({dataset:{open:'legacy'}})}});
 assert.equal(h.field('strengthPressure').value,'600');assert.equal(h.field('tightPressure').value,'6');assert.equal(h.field('strengthMinutes').value,'180');assert.equal(h.field('strengthStart').value,'600');assert.equal(h.field('pressurePreset').value,'manual');assert.equal(h.field('pressureMode').value,'');
 h.el('save').onclick();const saved=JSON.parse(h.sent.at(-1).report.payload);assert.equal(saved.strengthStart,'600');
});
test('Draft print requires the test start time and exposes the missing fields',()=>{
 const h=start();change(h,'customerName','Test');change(h,'scope','Testovací úsek');h.el('print').onclick();
 assert.match(h.alerts.at(-1),/PDF nemožno vytvoriť/);assert.match(h.el('check-list').innerHTML,/Čas začiatku pevnosti/);assert.match(h.el('printable').innerHTML,/PRACOVNÝ NÁHĽAD/);assert.doesNotMatch(h.el('printable').innerHTML,/VZOR/);
});
test('New copper d22 reports have construction descriptions and leave job data empty',()=>{
 const h=start();
 for(const key of ['scope','deviceId','technicalParameters','dimensions'])assert.match(h.field(key).value,/d22/);
 assert.match(h.field('technicalParameters').value,/22 mm/);
 assert.match(h.field('technicalParameters').value,/lisované spoje/);
 assert.equal(h.field('testedSection').value,h.field('scope').value);
 for(const key of ['pipeLength','volume','valveCount','operatingPressure','measuredPressure','mop','valves','instruments','documents','group','strengthGauge','strengthStartTime'])assert.equal(h.field(key).value,'',key);
 h.el('save').onclick();
 const saved=JSON.parse(h.sent.at(-1).report.payload);
 assert.equal(saved.dimensions,h.field('dimensions').value);assert.equal(saved.standardTest,true);
});
test('Copper template fills only empty draft fields and preserves recorded measurements and descriptions',()=>{
 const h=screen(),report={id:'copper-draft',reportNo:'RS-2026-25',inspectionDate:'2026-11-09',state:'draft',updatedAt:'2026-11-09T12:00:00Z',payload:JSON.stringify({scope:'Od plynomera po kotol',deviceId:'Vetva kotolne',technicalParameters:'Vlastný opis Cu d22',dimensions:'   ',strengthPressure:'6',strengthStart:'6',strengthEnd:'6',strengthAssessment:'Vyhovela',pressureBasisConfirmed:true})};
 h.deliver({type:'spp-state',customers:[],reports:[report],settings:{}});
 h.el('archive-list').onclick({target:{closest:()=>({dataset:{open:report.id}})}});
 assert.equal(h.field('dimensions').value,'   ','loading must not apply the template');
 h.el('apply-copper-template').onclick();
 assert.match(h.field('dimensions').value,/Cu d22/);
 assert.equal(h.field('scope').value,'Od plynomera po kotol');
 assert.equal(h.field('testedSection').value,'Od plynomera po kotol');
 assert.equal(h.field('deviceId').value,'Vetva kotolne');
 assert.equal(h.field('technicalParameters').value,'Vlastný opis Cu d22');
 assert.equal(h.field('strengthPressure').value,'6');
 assert.equal(h.field('strengthStart').value,'6');
 assert.equal(h.field('strengthEnd').value,'6');
 assert.equal(h.field('strengthAssessment').value,'Vyhovela');
 assert.equal(h.field('pressureBasisConfirmed').checked,false);
 assert.equal(h.sent.at(-1).dirty,true);
 h.field('pressureBasisConfirmed').checked=true;
 h.el('apply-copper-template').onclick();
 assert.equal(h.field('pressureBasisConfirmed').checked,true,'repeated application without changes is a no-op');
 assert.match(h.el('copper-template-status').textContent,/Žiadny údaj sa nezmenil/);
 h.el('save').onclick();
 assert.match(JSON.parse(h.sent.at(-1).report.payload).dimensions,/Cu d22/);
});

test('Copper template cannot change a reviewed or issued report',()=>{
 for(const state of ['ready','issued']){
  const h=start();h.field('state').value=state;h.field('dimensions').value='';
  h.el('apply-copper-template').onclick();
  assert.equal(h.field('dimensions').value,'');
  assert.match(h.alerts.at(-1),/iba do rozpracovanej/);
 }
});


test('SPP remembers setup once and new reports reuse it with a fresh standard test',()=>{
 const h=start();change(h,'strengthGauge','Manometer 123');change(h,'strengthCalibration','Doklad 2026-01');change(h,'procedureArticle','Overený článok RT');change(h,'mop','2');change(h,'operatingPressure','2');change(h,'volume','6.3');change(h,'strengthStart','5');
 h.field('pressureBasisConfirmed').checked=true;h.el('save-profile').onclick();
 const request=h.sent.at(-1);assert.equal(request.type,'spp-save-profile');assert.equal(request.expectedProfile,'null');
 assert.equal(request.values.strengthGauge,'Manometer 123');assert.equal(request.values.strengthStart,undefined);assert.equal(request.values.volume,undefined);assert.equal(request.values.pressureBasisConfirmed,undefined);
 const profile={version:1,values:request.values};h.deliver({type:'spp-profile-saved',profile});
 assert.equal(h.el('save-profile').disabled,false);h.el('new').onclick();
 assert.equal(h.field('strengthGauge').value,'Manometer 123');assert.equal(h.field('procedureArticle').value,'Overený článok RT');assert.equal(h.field('mop').value,'2');
 assert.equal(h.field('strengthStart').value,'5');assert.equal(h.field('volume').value,'');
 const next=screen();next.deliver({type:'spp-state',customers:[],reports:[],settings:{sppProfile:profile}});next.el('new').onclick();
 assert.equal(next.field('strengthGauge').value,'Manometer 123');
 change(next,'strengthGauge','Vlastné meradlo');next.deliver({type:'spp-state',customers:[],reports:[],settings:{sppProfile:{version:1,values:{strengthGauge:'Iné'}}}});
 assert.equal(next.field('strengthGauge').value,'Vlastné meradlo','background sync must not overwrite an open report');
 next.el('apply-profile').onclick();assert.equal(next.field('strengthGauge').value,'Vlastné meradlo');
});

test('Equal-pressure shortcut copies the start value; generated text follows readings',()=>{
 const h=start();change(h,'strengthStart','5.01');assert.equal(h.field('standardTest').checked,false);h.el('same-strength').onclick();assert.equal(h.field('strengthEnd').value,'5.01');
 change(h,'tightStart','2.02');h.el('same-tight').onclick();h.el('next-output').onclick();
 assert.match(h.field('pressureResult').value,/5.01 → 5.01/);assert.match(h.field('findings').value,/2.02 → 2.02/);
 change(h,'tightEnd','2.01');assert.match(h.field('pressureResult').value,/pokles 0.010/);
 change(h,'findings','Môj vlastný zápis');change(h,'tightEnd','2.00');assert.equal(h.field('findings').value,'Môj vlastný zápis');
 change(h,'state','issued');const previous=h.field('strengthEnd').value;change(h,'strengthStart','5.2');h.el('same-strength').onclick();assert.equal(h.field('strengthEnd').value,previous);
});
test('Profile save failures allow retry and do not change the active report',()=>{
 const h=start();change(h,'strengthGauge','Prístroj');h.el('save-profile').onclick();h.deliver({type:'spp-profile-error',message:'Skúste znova'});
 assert.equal(h.el('save-profile').disabled,false);assert.equal(h.field('strengthGauge').value,'Prístroj');
 h.el('save-profile').onclick();assert.equal(h.sent.at(-1).type,'spp-save-profile');
});

test('A new report reuses the customer address as inspection place until manually changed',()=>{
 const h=start();change(h,'street','Ulica 12');change(h,'city','Rajec');
 assert.equal(h.field('inspectionPlace').value,'Ulica 12, Rajec');
 change(h,'inspectionPlace','Iný objekt');change(h,'city','Žilina');assert.equal(h.field('inspectionPlace').value,'Iný objekt');
});

test('Pipe segments compute length and volume and the standard test follows the volume',()=>{
 const h=start();change(h,'mop','2');change(h,'operatingPressure','2');
 change(h,'pipeType1','cu22');change(h,'pipeLength1','18');change(h,'pipeType2','cu15');change(h,'pipeLength2','4');
 assert.equal(h.field('pipeLength').value,'22');assert.equal(h.field('volume').value,'6.2');
 assert.match(h.field('dimensions').value,/Cu 22 × 1 – 18 m; Cu 15 × 1 – 4 m/);
 assert.equal(h.field('strengthMinutes').value,'15');
 change(h,'pipeType3','steel50');change(h,'pipeLength3','25');
 assert.equal(h.field('volume').value,'61.5');assert.equal(h.field('strengthMinutes').value,'30');assert.equal(h.field('strengthStart').value,'5');
 change(h,'dimensions','Vlastný opis');change(h,'pipeLength3','26');assert.equal(h.field('dimensions').value,'Vlastný opis');
});

test('Recommended next inspection and test follow appendix 10 for the group and end of month',()=>{
 const h=start();change(h,'inspectionDate','2026-12-20');change(h,'group','Bg, Bh');
 assert.equal(h.field('nextInspection').value,'2027-12-31');assert.equal(h.field('nextTest').value,'2029-12-31');
 change(h,'group','Bg');assert.equal(h.field('nextInspection').value,'2029-12-31');assert.equal(h.field('nextTest').value,'2032-12-31');
 change(h,'nextTest','2031-06-30');change(h,'group','Bh');assert.equal(h.field('nextTest').value,'2031-06-30','manual term is kept');
 assert.equal(h.field('gasAdmissionEnabled').checked,true);
});

test('Saved PDF is named after the customer and the report number',()=>{
 const src=require('node:fs').readFileSync('public/spp-app.html','utf8'),script=src.match(/<script>([\s\S]*?)<\/script>/)[1];
 const pdfName=new Function('operator','fields',script.match(/function pdfName[^\n]*/)[0]+';return pdfName;')(d=>d.customerName,()=>({}));
 assert.equal(pdfName({customerName:'Ján Novák',reportNo:'RS-2026-0007'}),'Ján Novák-RS-2026-0007');
 assert.equal(pdfName({customerName:'Firma s.r.o. / Rajec',reportNo:'RS-2026-8'}),'Firma s.r.o. Rajec-RS-2026-8');
 assert.match(script,/printWithName\(\)/);
});

test('Customer search finds contacts and earlier revisions by name, initials or address and carries the equipment',()=>{
 const h=screen(),old={id:'old',reportNo:'RS-2025-0003',inspectionDate:'2025-05-10',state:'issued',updatedAt:'2025-05-10T10:00:00Z',customerName:'Ján Novák',address:'Hlavná 12, Rajec',
  payload:JSON.stringify({customerName:'Ján Novák',street:'Hlavná 12',city:'Rajec',phone:'0900111222',group:'Bg, Bh',mop:'2',operatingPressure:'2',pipeType1:'cu22',pipeLength1:'18',scope:'Domový plynovod Novák',strengthStart:'4.5',conclusion:'X',defectStatus:'none'})};
 h.deliver({type:'spp-state',customers:[{id:'c2',name:'Peter Malý',address:'Lipová 3, Žilina',phone:'0900333444'}],reports:[old],settings:{}});h.el('new').onclick();
 change(h,'customerName','jn');assert.match(h.el('customer-suggestions').innerHTML,/Ján Novák/);assert.match(h.el('customer-suggestions').innerHTML,/RS-2025-0003/);
 change(h,'customerName','');change(h,'street','lipov');assert.match(h.el('address-suggestions').innerHTML,/Peter Malý/);
 change(h,'street','');change(h,'customerName','hlavna');
 h.el('customer-suggestions').onclick({target:{closest:()=>({dataset:{place:'0'}})}});
 assert.equal(h.field('customerName').value,'Ján Novák');assert.equal(h.field('phone').value,'0900111222');assert.equal(h.field('scope').value,'Domový plynovod Novák');
 assert.equal(h.field('volume').value,'5.7');assert.match(h.field('previousReport').value,/RS-2025-0003/);
 assert.equal(h.field('strengthStart').value,'5','readings are never carried');assert.notEqual(h.field('reportNo').value,'RS-2025-0003');
 assert.ok(h.field('nextInspection').value);
});

test('Archive starts a new periodic revision from a saved report',()=>{
 const h=screen(),old={id:'old',reportNo:'RS-2025-0003',inspectionDate:'2025-05-10',state:'issued',updatedAt:'2025-05-10T10:00:00Z',customerName:'Ján Novák',address:'Hlavná 12, Rajec',payload:JSON.stringify({customerName:'Ján Novák',street:'Hlavná 12',city:'Rajec',scope:'Domový plynovod Novák',defectStatus:'found'})};
 h.deliver({type:'spp-state',customers:[],reports:[old],settings:{}});
 assert.match(h.el('archive-list').innerHTML,/data-repeat="old"/);
 h.el('archive-list').onclick({target:{closest:()=>({dataset:{repeat:'old'}})}});
 assert.equal(h.field('reportTemplate').value,'operational');assert.equal(h.field('scope').value,'Domový plynovod Novák');assert.equal(h.field('previousFix').value,'');assert.match(h.field('previousReport').value,/RS-2025-0003 zo dňa/);
});
