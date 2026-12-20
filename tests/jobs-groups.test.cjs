const {test}=require('node:test');const a=require('node:assert/strict');
const {groupJobs,jobsPage}=require('../.build/modules/jobs.js');const {jobFilterChips}=require('../.build/modules/navigation.js');const {emptyData}=require('../.build/domain.js');
const job=(id,start,status='planned')=>({id,start,status,duration:60,kind:'servis',customerId:'c',title:'Zákazka '+id,number:id,updatedAt:'2026-12-01T00:00:00Z'});
test('job list puts overdue open work and today first, history last',()=>{
 const g=groupJobs([job('old','2026-12-01T08:00:00Z','done'),job('late','2026-12-10T08:00:00Z'),job('now','2026-12-20T08:00:00Z'),job('soon2','2026-12-23T08:00:00Z'),job('soon1','2026-12-21T08:00:00Z'),job('none','')],'2026-12-20');
 a.deepEqual(g.map(([t,j])=>[t,j.map(x=>x.id)]),[['Po termíne, stále otvorené',['late']],['Dnes',['now']],['Nadchádzajúce',['soon1','soon2']],['Bez termínu',['none']],['Staršie',['old']]]);
});
test('status chips show counts and keep the filter values',()=>{
 const h=jobFilterChips('done',{open:2,done:1,all:3});
 for(const v of ['open','done',''])a.ok(h.includes('data-filter="'+v+'"'));
 a.ok(h.includes('aria-pressed="true"'));a.ok(h.includes('<b>3</b>'));
 const d=emptyData();d.customers=[{id:'c',name:'Pavol'}];d.jobs=[job('x','2026-12-20T08:00:00Z')];
 const page=jobsPage(d,{route:'jobs',query:'',filter:'done',selectedCustomer:'',customerTab:'customers',date:'2026-12-20',month:'2026-12',calendarMode:'week',knowledgeTab:'all',workspace:'real'});
 a.ok(page.includes('Nič nezodpovedá filtru'));a.ok(page.includes('data-action="route-revisions"'));
});
