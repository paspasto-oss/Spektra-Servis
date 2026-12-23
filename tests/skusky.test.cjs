const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../public/skusky-app.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const logic=script.slice(script.indexOf('const num='),script.indexOf('/* ---------- Formulár'));
const ctx={};vm.runInNewContext(logic+';this.api={TYPES,plan,stageList,tankCalc,sewerCalc,verdict,autoConclusion,addMinutes};',ctx);
const {stageList,tankCalc,verdict,autoConclusion}=ctx.api,plan=d=>JSON.parse(JSON.stringify(ctx.api.plan(d)));
const stages=(type,extra={})=>{const p=plan({testType:type,...extra}),d={testType:type,startTime:'08:00',leaks:'none',...extra};p.stages.forEach((s,i)=>{const pr=String(s[3]??p.testPressure);d[`st${i+1}Name`]=s[0];d[`st${i+1}Minutes`]=String(s[1]);d[`st${i+1}Limit`]=s[2]===null?'':String(s[2]);d[`st${i+1}Start`]=pr;d[`st${i+1}End`]=pr;});return {p,d};};

test('Pressure test plans follow the selected standard',()=>{
 assert.equal(plan({testType:'water',material:'PP-R'}).testPressure,11);
 assert.deepEqual(plan({testType:'water',material:'PP-R'}).stages.map(s=>[s[1],s[2]]),[[30,null],[30,0.6],[120,0.2]]);
 assert.deepEqual(plan({testType:'water',material:'Meď'}).stages.map(s=>[s[1],s[2]]),[[30,0]]);
 assert.equal(plan({testType:'heating',operatingPressure:'3'}).testPressure,4);
 assert.equal(plan({testType:'heating',operatingPressure:'6'}).testPressure,7.8);
 assert.equal(plan({testType:'floor',operatingPressure:'2'}).testPressure,6);
 assert.equal(plan({testType:'floor',operatingPressure:'4'}).testPressure,8);
 assert.equal(plan({testType:'floor',operatingPressure:'3'}).stages[0][1],1440);
});

test('Stage times run in sequence and drops are judged against the limits',()=>{
 const {d}=stages('water',{material:'PP-R'});
 const st=stageList(d);assert.deepEqual([...st].map(s=>s.from+'-'+s.to),['08:00-08:30','08:30-09:00','09:00-11:00']);
 assert.equal(verdict(d),'Vyhovela');assert.match(autoConclusion(d),/STN EN 806-4 vyhovela/);
 d.st3End='10.85';assert.equal(verdict(d),'Vyhovela','0.15 bar is within 0.2 bar');
 d.st3End='10.7';assert.equal(verdict(d),'Nevyhovela');
 d.st3End='11';d.leaks='found';assert.equal(verdict(d),'Nevyhovela');
 d.leaks='none';d.st2End='';assert.equal(verdict(d),'Neúplné meranie');
});

test('Tank watertightness converts the level drop into a water loss',()=>{
 const d={testType:'tank',tankLevelStart:'1500',tankLevelEnd:'1498',tankCorrection:'1',tankLevelArea:'5',tankWettedArea:'18',tankLimit:'0.3',leaks:'none'};
 assert.deepEqual({...tankCalc(d)},{drop:1,loss:5,perM2:0.28,limit:0.3,ok:true});
 assert.equal(verdict(d),'Vyhovela');
 d.tankLimit='0.1';assert.equal(verdict(d),'Nevyhovela');
 d.tankLimit='';d.tankLevelEnd='1499';assert.equal(verdict(d),'Vyhovela','no drop after correction passes without a limit');
});

test('Flushing is judged by the water at the outlet',()=>{
 assert.equal(verdict({testType:'flushWater',flushWaterState:'Čistá, bez mechanických nečistôt a zákalu',leaks:'none'}),'Vyhovel');
 assert.equal(verdict({testType:'flushHeating',flushWaterState:'S nečistotami – preplach treba zopakovať',leaks:'none'}),'Nevyhovel');
});

test('Pressure-test module speaks the shared protocol and saves into its own collection',()=>{
 assert.match(script,/type:'spp-save'/);assert.match(script,/type:'spp-ready'/);
 const app=fs.readFileSync(__dirname+'/../src/app.ts','utf8');
 assert.match(app,/tests-frame/);assert.match(app,/'testReports'/);
 assert.match(fs.readFileSync(__dirname+'/../src/modules/apps.ts','utf8'),/skusky-app\.html/);
 assert.match(fs.readFileSync(__dirname+'/../src/domain.ts','utf8'),/testReports/);
});

test('Sewer watertightness follows STN EN 1610 limits per wetted area',()=>{
 const {sewerCalc}=ctx.api;
 const d={testType:'sewerOut',sewerDn:'150',pipeLength:'20',sewerScope:'pipes',sewerAdded:'1.3',leaks:'none'};
 const c=sewerCalc(d);assert.equal(c.area,9.42);assert.equal(c.limit,0.15);assert.equal(c.perM2,0.138);assert.equal(verdict(d),'Vyhovela');
 d.sewerAdded='1.6';assert.equal(verdict(d),'Nevyhovela');
 d.sewerScope='mixed';assert.equal(verdict(d),'Vyhovela','0.17 l/m² is within 0.20 l/m² with manholes');
 assert.match(autoConclusion(d),/STN EN 1610 vyhovela/);
 const inside={testType:'sewerIn',sewerDn:'110',pipeLength:'12',sewerAdded:'0',leaks:'none'};assert.equal(verdict(inside),'Vyhovela');
 inside.sewerAdded='0.5';assert.equal(verdict(inside),'Nevyhovela','inside drainage must not lose water without a set limit');
 assert.equal(verdict({...inside,sewerAdded:''}),'Neúplné meranie');
});

test('Air tests: 150 mbar tightness and load test for pipes, STN EN 1610 method L for sewers',()=>{
 const a=plan({testType:'water',testMedium:'air',maxDn:'small'});
 assert.deepEqual(a.stages.map(x=>[x[1],x[2],x[3]]),[[120,0,0.15],[10,0,3]]);
 assert.equal(plan({testType:'heating',testMedium:'air',maxDn:'large',pipeVolume:'250'}).stages[0][1],160);
 assert.equal(plan({testType:'floor',testMedium:'air',maxDn:'large'}).stages[1][3],1);
 const {d}=stages('water',{testMedium:'air',maxDn:'small'});
 assert.equal(d.st1Start,'0.15');assert.equal(d.st2Start,'3');assert.equal(verdict(d),'Vyhovela');
 d.st1End='0.148';assert.equal(verdict(d),'Nevyhovela','any drop fails the air tightness test');
 const {sewerCalc}=ctx.api;
 const sw={testType:'sewerOut',testMedium:'air',sewerAirMethod:'LC',sewerDn:'150',sewerAirStart:'100',sewerAirEnd:'90',leaks:'none'};
 const c=sewerCalc(sw);assert.equal(c.minutes,3);assert.equal(c.dp,15);assert.equal(c.drop,10);assert.equal(verdict(sw),'Vyhovela');
 sw.sewerAirEnd='80';assert.equal(verdict(sw),'Nevyhovela');
 assert.equal(sewerCalc({...sw,sewerDn:'300',sewerAirMethod:'LA'}).minutes,7);
});

test('Sewer sections are judged one by one and their lengths add up',()=>{
 const sl=script.slice(script.indexOf('const num='),script.indexOf('/* ---------- Formulár'));
 const c2={};vm.runInNewContext(sl+';this.api={verdict,autoConclusion,sewerSections,sectionCalc,sectionsLength};',c2);
 const {verdict:v,autoConclusion:ac,sectionCalc,sectionsLength}=c2.api;
 const secs=[{name:'Hala A západ',route:'DŠ5 – DŠ2b',dn:'250',length:'152',start:'100',end:'100'},{name:'Hala A východ',route:'DŠ8 – DŠ2b',dn:'200',length:'129',start:'100',end:'98'},{name:'Pripájací',route:'DŠ2b – V3',dn:'300',length:'8',start:'100',end:'100'}];
 const d={testType:'sewerOut',testMedium:'air',sewerAirMethod:'LC',sewerDn:'110',leaks:'none',sewerSections:JSON.stringify(secs)};
 assert.equal(sectionsLength(d),289);
 assert.equal(sectionCalc(d,secs[0]).minutes,4,'DN 250 uses the DN 300 row of table 3');
 assert.equal(sectionCalc(d,secs[1]).minutes,3);
 assert.equal(v(d),'Vyhovela');assert.match(ac(d),/vo všetkých 3 skúšaných úsekoch/);
 secs[1].end='80';d.sewerSections=JSON.stringify(secs);assert.equal(v(d),'Nevyhovela','one failing section fails the protocol');
 secs[1].end='';d.sewerSections=JSON.stringify(secs);assert.equal(v(d),'Neúplné meranie');
 assert.equal(v({...d,sewerSections:''}),'Neúplné meranie','without sections the single measurement is used');
});

test('Sewer form asks for the gauge, its calibration and the sections',()=>{
 assert.match(html,/sewer-only">Meradlo – typ, rozsah a výrobné číslo/);
 assert.match(html,/sewer-only">Kalibrácia \/ platnosť/);
 assert.match(html,/id="sections-card"/);
 assert.match(script,/need\('gaugeCalibration','Kalibrácia meradla'\)/);
 assert.match(script,/sec\('Skúšané úseky'/);
});
