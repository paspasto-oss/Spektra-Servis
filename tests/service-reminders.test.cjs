const {test}=require('node:test'),a=require('node:assert/strict');
const {emptyData,validateData}=require('../.build/domain.js');
const R=require('../.build/lib/service-reminders.js');
const {editorContent}=require('../.build/modules/editors.js');
const at='2026-12-01T06:00:00.000Z',now='2026-12-28';
const c=(x={})=>({id:'c',createdAt:at,updatedAt:at,name:'Ján Novák',company:'',phone:'0900',email:'jan@example.test',address:'Rajec',notes:'',archived:false,...x});
const d=(x={})=>({id:'d',createdAt:at,updatedAt:at,customerId:'c',type:'heatpump',manufacturer:'Panasonic',model:'WH-MDC09',serial:'',location:'Rajec 5',nextService:'2027-01-20',notes:'',archived:false,...x});
const j=(x={})=>({id:'j',createdAt:at,updatedAt:at,number:'S-2027-0001',customerId:'c',deviceId:'d',title:'Ročný servis',kind:'servis',status:'planned',start:'2027-01-10T09:00:00.000Z',duration:60,address:'Rajec',issue:'',resolution:'',result:'pending',payment:'unpaid',amount:null,version:0,...x});
const data=(p={})=>({...emptyData(),customers:[c()],devices:[d()],...p});
const states=x=>R.dueReminders(x,now).map(r=>r.state);
test('a reminder waits 30 days ahead, stays after the date and stops once a visit is planned',()=>{
 a.deepEqual(states(data()),['ready']);
 a.deepEqual(states(data({devices:[d({nextService:'2027-01-27'})]})),['ready']);a.deepEqual(states(data({devices:[d({nextService:'2027-01-28'})]})),[]);
 a.equal(R.dueReminders(data({devices:[d({nextService:'2026-12-20'})]}),now)[0].days,-8);
 a.deepEqual(states(data({jobs:[j()]})),[]);
 a.deepEqual(states(data({jobs:[j({status:'cancelled'})]})),['ready']);a.deepEqual(states(data({jobs:[j({kind:'obhliadka'})]})),['ready']);
 a.deepEqual(states(data({jobs:[j({start:'2026-12-01T09:00:00.000Z'})]})),['ready'],'missed visit does not hide the customer');
 a.deepEqual(states(data({devices:[d({archived:true})]})),[]);a.deepEqual(states(data({devices:[d({nextService:''})]})),[]);
});
test('opt-out, missing e-mail and an already sent reminder are never ready to send',()=>{
 a.deepEqual(states(data({customers:[c({noReminders:true})]})),['opted-out']);a.deepEqual(states(data({customers:[c({email:''})]})),['no-email']);
 const sent=d({serviceNotice:{due:'2027-01-20',sentAt:at,to:'jan@example.test',via:'mail'}});a.deepEqual(states(data({devices:[sent]})),['sent']);
 a.deepEqual(states(data({devices:[{...sent,nextService:'2027-01-22'}]})),['ready'],'a new date needs a new reminder');
 const clean=validateData(data({customers:[c({noReminders:true})],devices:[sent]}));a.equal(clean.customers[0].noReminders,true);a.deepEqual(clean.devices[0].serviceNotice,sent.serviceNotice);
 a.throws(()=>validateData(data({devices:[d({serviceNotice:{due:'x',sentAt:at,to:'',via:'mail'}})]})));
});
test('next service is a year after the visit and never shortens a later date',()=>{
 a.equal(R.nextServiceAfter(d({nextService:''}),{start:'2026-12-22T09:00:00.000Z'},now),'2027-12-22');
 a.equal(R.nextServiceAfter(d(),{start:''},now),'2027-12-28');a.equal(R.nextServiceAfter(d(),{start:'2027-02-01T09:00:00.000Z'},now),'2027-12-28','finished before the planned day');
 a.equal(R.nextServiceAfter(d({nextService:'2028-05-01'}),{start:''},now),'2028-05-01');a.equal(R.addMonths('2028-02-29',12),'2029-02-28');
});
test('a repair does not suggest moving the yearly date',()=>{
 a.equal(R.looksAnnual(j(),d(),now),true);a.equal(R.looksAnnual(j({kind:'montaz',title:'Montáž'}),d(),now),true);
 a.equal(R.looksAnnual(j({title:'Porucha E12'}),d({nextService:'2027-08-01'}),now),false);a.equal(R.looksAnnual(j({status:'done'}),d(),now),false);
 a.match(editorContent({type:'job',id:'j',revision:0},data({jobs:[j()]})).content,/name="annualService" checked/);
});
test('mail names the device and date, offers an opt-out and survives a mailto link',()=>{
 const m=R.reminderMail({device:d(),customer:c(),days:23});a.match(m.text,/20\. januára 2027/);a.match(m.text,/tepelné čerpadlo Panasonic WH-MDC09/);a.match(m.text,/odpíšte NIE/);
 const u=new URL(R.mailtoLink('jan@example.test',{subject:'A & B',text:'1\n2?'}));a.equal(u.pathname,'jan@example.test');a.equal(u.searchParams.get('subject'),'A & B');a.equal(u.searchParams.get('body'),'1\r\n2?');
 a.match(R.reminderMail({device:d(),customer:c(),days:-3}).text,/uplynul/);
});
