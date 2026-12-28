const {test}=require('node:test'),a=require('node:assert/strict');
const {emptyData,applyJobLinks,validateData}=require('../.build/domain.js');
const {mergeData}=require('../.build/lib/sync-merge.js');
const {jobCard}=require('../.build/ui.js');
const {editorContent}=require('../.build/modules/editors.js');
const at='2026-12-23T06:00:00.000Z',later='2026-12-23T07:00:00.000Z';
const base=()=>{const d=emptyData();d.customers=[{id:'c',createdAt:at,updatedAt:at,name:'Ján',company:'',phone:'0900',email:'',address:'Rajec',notes:'',archived:false}];d.jobs=[{id:'j',createdAt:at,updatedAt:at,number:'S-2026-0001',customerId:'c',deviceId:'',title:'Obhliadka klimatizácie',kind:'obhliadka',status:'new',start:'',duration:60,address:'Žilina 2',issue:'',resolution:'',result:'pending',payment:'unpaid',amount:null,version:0}];return d;};
const quote=(x={})=>({id:'q',number:'CP-7',status:'sent',total:1200,count:1,updatedAt:at,...x});
test('reported documents attach only to a known job and survive validation',()=>{
 const d=base(),next=applyJobLinks(d,[{jobId:'nope',quote:quote()},{jobId:'j',quote:quote(),inspection:{id:'i',status:'completed',photos:4,updatedAt:at}}]);
 a.equal(d.jobs[0].documents,undefined);a.equal(next.jobs[0].documents.quote.number,'CP-7');
 a.deepEqual(validateData(next).jobs[0].documents,next.jobs[0].documents);
 a.equal(applyJobLinks(next,[{jobId:'j',quote:quote({updatedAt:later})}]),null,'time alone is not a change');
 a.equal(applyJobLinks(next,[{jobId:'j',quote:quote({status:'approved',updatedAt:later})}]).jobs[0].documents.inspection.photos,4);
 a.equal(applyJobLinks(next,[{jobId:'j',quote:quote({status:'draft',updatedAt:'2026-01-01T00:00:00.000Z'})}]),null,'older report is ignored');
 for(const bad of [null,'x',[null],[{jobId:'j',quote:quote({status:'__proto__'})}],[{jobId:'j',quote:quote({total:-1})}]])a.equal(applyJobLinks(d,bad),null);
});
test('two devices reporting different states merge without asking the technician',()=>{
 const b=base(),l=structuredClone(b),r=structuredClone(b);l.jobs[0].documents={quote:quote()};r.jobs[0].documents={quote:quote({status:'approved',updatedAt:later})};
 const m=mergeData(b,l,r);a.deepEqual(m.conflicts,[]);a.equal(m.data.jobs[0].documents.quote.status,'approved');
});
test('job card offers the inspection, then shows documents and installation planning',()=>{
 const d=base();a.match(jobCard(d.jobs[0],d),/data-action="job-inspection"/);
 d.jobs[0].documents={quote:quote({number:'<b>',status:'approved'}),inspection:{id:'i',status:'converted',photos:0,updatedAt:at}};
 const html=jobCard(d.jobs[0],d);a.match(html,/Bez fotiek/);a.match(html,/Schválená/);a.match(html,/data-action="job-montage"/);a.doesNotMatch(html,/<b>/);
 const {content}=editorContent({type:'job',id:'',revision:0,customerId:'c',kind:'montaz',title:'Montáž',address:'Žilina 2'},d);
 a.match(content,/value="montaz" checked/);a.match(content,/value="Žilina 2"/);
});
