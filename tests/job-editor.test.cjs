const {test}=require('node:test');const a=require('node:assert/strict');
const {editorContent,whenLabel}=require('../.build/modules/editors.js');const {emptyData}=require('../.build/domain.js');
const data=()=>{const d=emptyData();d.customers=[{id:'c',name:'Pavol',address:'Rajec',archived:false}];return d;};
test('new job form is short: kind chips, quick day, duration chips, automatic status',()=>{
 const {content}=editorContent({type:'job',id:'',revision:0},data());
 for(const v of ['servis','revizia','obhliadka','montaz'])a.ok(content.includes('name="kind" value="'+v+'"'));
 for(const w of ['today','tomorrow','none'])a.ok(content.includes('data-when="'+w+'"'));
 for(const m of ['30','60','120','240','480'])a.ok(content.includes('name="durationPreset" value="'+m+'"'));
 a.match(content,/name="status" value="auto"/);a.doesNotMatch(content,/job-completion/);a.doesNotMatch(content,/form-intro/);
 a.match(content,/name="startDate"/);a.match(content,/name="startTime"/);
});
test('existing job keeps status choice and completion section',()=>{
 const d=data();d.jobs=[{id:'j',number:'S-2026-0001',customerId:'c',deviceId:'',title:'T',kind:'revizia',status:'active',start:'2026-12-21T07:00:00.000Z',duration:120,address:'',issue:'',resolution:'',result:'pending',payment:'unpaid',amount:null}];
 const {content}=editorContent({type:'job',id:'j',revision:0},d);
 a.match(content,/<select name="status"/);a.match(content,/job-completion/);
 a.match(content,/name="kind" value="revizia" checked/);a.match(content,/name="durationPreset" value="120" checked/);
 a.match(content,/name="startDate"[^>]*value="2026-12-21"/);a.match(content,/name="startTime"[^>]*value="08:00"/);
});
test('readable date check text',()=>{
 a.match(whenLabel('2026-12-21','08:00'),/^Pondelok 21\. decembra o 8:00$/);
 a.match(whenLabel('',''),/Bez termínu/);a.match(whenLabel('2026-12-21',''),/doplňte čas/);
});
