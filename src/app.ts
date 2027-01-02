import {mainNavigation,moreNavigation,revisionPage,agendaOptions} from './modules/navigation.js';
import {monitoringPage} from './modules/monitoring.js';
import {stocksPage,type StockView} from './modules/stocks.js';
import {installCalendarSwipe} from './lib/calendar-swipe.js';
import {readPohodaCategories,readPohodaStocks,initCloud,loginCloud,logoutCloud,enableCloud,synchronize,cloudState,cloudUser} from './lib/cloud.js';
import {cloudSettings,filesPage} from './modules/cloud-settings.js';
import {queuedFiles,queueFile,fileType,type PendingFile} from './lib/file-queue.js';
import {listManuals} from './lib/manual-store.js';
import {loadRecovery,loadSyncMeta} from './lib/store.js';
import {oneDriveState,oneDriveAccountId,resumeOneDrive,uploadAttachment,attachmentBlob} from './lib/onedrive.js';
import { oneDriveClientId, prepareOneDrive, saveOneDriveClientId, connectOneDrive, disconnectOneDrive, uploadOneDriveBackup } from './lib/onedrive.js';
import { APPS, openIntegration, mapStocks, mergeStockCatalog, totals, type CostLine } from './lib/commerce.js';
import { mergeContacts, money, costSummary, costRows, readCostRows } from './modules/commerce.js';
import {googleSyncState,googleAction,loadGoogleState,beginGoogleConnect,finishGoogleConnect,loadGoogleEvents,googleUrl,googleLink,eventRange,resetGoogleSync} from './lib/google-sync.js';
import { setManualRefresh, uploadManual, deleteManual, manualFilter } from './modules/manuals.js';
import { applyJobLinks, APP_VERSION, emptyData, stamp, validateData, nextNumber, normalize, sameCustomer, deviceName, type Data, type Job, type Customer, type Device, type Tip, type SppReport } from './domain.js';
import { today, addDays, dateLabel, localDate, toUtc, googleCalendarUrl, makeIcs, conflicts } from './lib/calendar.js';
import { load, save, type Workspace } from './lib/store.js';
import { download, exportBackup, importBackup } from './lib/backup.js';
import { button, icon, e, SI_MARK, type ViewState } from './ui.js';
import { dashboard } from './modules/dashboard.js';
import { jobsPage } from './modules/jobs.js';
import { customersPage } from './modules/customers.js';
import { calendarPage } from './modules/calendar-view.js';
import { knowledgePage } from './modules/knowledge.js';
import { settingsPage } from './modules/settings.js';
import { embeddedApp, sppRevisionPage, testsPage } from './modules/apps.js';
import { companyByIco } from './lib/company-register.js';
import { editorContent, deviceOptions, whenLabel, type Editor, type EditorType } from './modules/editors.js';
import { demoData } from './demo.js';
import { dueReminders, mailtoLink, nextServiceAfter, reminderMail } from './lib/service-reminders.js';
import { applyTheme, setThemeChoice, watchSystemTheme, type ThemeChoice } from './lib/theme.js';

const routes: [string, string, string][] = [['home', 'Prehľad', 'home'], ['jobs', 'Zákazky', 'jobs'], ['calendar', 'Kalendár', 'calendar'], ['customers', 'Adresár', 'customers'], ['quotes','Cenové ponuky','euro'], ['monitoring','Monitoring kotlov','boiler'], ['revisions','Revízie','shield'], ['rs2','RS2 revízie','shield'], ['spp','SPP revízie','file'], ['tests','Tlakové skúšky','file'], ['doklad','Príjmový doklad','file'], ['knowledge', 'Knižnica znalostí', 'knowledge'], ['commerce','Zásoby','archive'],['files','Súbory / OneDrive','upload']];
let data: Data = emptyData(), ready = false, busy = false, editor: Editor | null = null, dirty = false;
let state: ViewState = { route: 'home', query: '', filter: '', customerTab: 'customers', selectedCustomer: '', date: today(), month: today().slice(0, 7), calendarMode: 'week', knowledgeTab: 'all', workspace: 'real' };
const root = document.querySelector<HTMLElement>('#app')!;
applyTheme(); watchSystemTheme();
const dialog = document.querySelector<HTMLDialogElement>('#editor')!;
const toastElement = document.querySelector<HTMLElement>('#toast')!;
let googleBusy=false,googlePending=false;
let oneDriveBusy=false, syncBusy=false, fileBusy=false, sppDirty=false;
let fileQueue:PendingFile[]=[],fileStatus='';
let integrationBusy=false, costJobId='', costRevision=0, costLines:CostLine[]=[];
let pendingEditor: { type: EditorType; extra: Partial<Editor> } | null = null;
let toastTimer: ReturnType<typeof setTimeout>;
function message(text: string, error = false): void { toastElement.textContent = text; toastElement.className = 'toast visible' + (error ? ' error' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastElement.className = 'toast', error ? 8000 : 4500); }
function errorText(err: unknown): string {
  if (!(err instanceof Error)) return 'Operácia sa nepodarila.';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'Server neodpovedal včas. Skúste to znova o chvíľu; miestne údaje zostali uložené v telefóne.';
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(err.message)) return navigator.onLine ? 'Nepodarilo sa spojiť so serverom (cloud / Google kalendár). Miestne údaje zostali uložené v telefóne; skúste to znova o chvíľu.' : 'Telefón je offline. Údaje sa uložili v telefóne a zosynchronizujú sa po pripojení.';
  return err.message;
}
function fail(err: unknown): void { const text = errorText(err); if (dialog.open) { const el = dialog.querySelector<HTMLElement>('#form-error'); if (el) { el.textContent = text; el.hidden = false; el.scrollIntoView({ block: 'nearest' }); } } message(text, true); }
function nav(route: string): void { if(sppDirty&&route!==state.route&&!confirm('SPP správa obsahuje neuložené zmeny. Opustiť ju bez uloženia?'))return; sppDirty=false; state.route = route; state.query = ''; state.filter = ''; if (route !== 'jobs') state.selectedCustomer = ''; location.hash = route; render(); window.scrollTo({ top: 0 }); }
function render(): void {
  if (!ready) return;
  scheduleStocks();
  scheduleGoogle();
  // Background saves and connectivity changes must not recreate an embedded
  // editor: cross-origin focus cannot be inspected and its draft lives there.
  const embedded=document.querySelector<HTMLIFrameElement>('.module-frame[data-agenda]');
  if(embedded?.dataset.agenda===state.route){showSyncStatus();return;}
  const sppFrame=document.querySelector<HTMLIFrameElement>('.spp-frame,.tests-frame');
  if((state.route==='spp'||state.route==='tests')&&sppFrame){
    const tests=sppFrame.classList.contains('tests-frame');
    sppFrame.contentWindow?.postMessage({type:'spp-state',customers:data.customers.filter(c=>!c.archived),reports:(tests?data.testReports:data.sppReports)||[],settings:data.settings},location.origin);
    showSyncStatus();return;
  }
  sppDirty=false;
  const previousCalendar=document.querySelector<HTMLElement>('.time-calendar');
  const calendarPosition=previousCalendar?{top:previousCalendar.scrollTop,left:previousCalendar.scrollLeft,mode:previousCalendar.dataset.mode}:null;
  const pages: Record<string, () => string> = { monitoring:()=>monitoringPage(), revisions:()=>revisionPage(), home: () => dashboard(data, state), jobs: () => jobsPage(data, state), customers: () => customersPage(data, state), calendar: () => calendarPage(data, state), quotes:()=>embeddedApp('quotes'), rs2:()=>embeddedApp('rs2'), doklad:()=>embeddedApp('doklad'), spp:()=>sppRevisionPage(), tests:()=>testsPage(), knowledge: () => knowledgePage(data, state), commerce: () => stocksPage(stockView,state.query,!!cloudUser(),state.workspace==='demo'), files:()=>state.workspace==='demo'?'<p>Prílohy sú dostupné vo vlastnom pracovnom priestore.</p>':filesPage(data,fileQueue.filter(f=>f.owner===cloudUser()),fileStatus), settings: () => settingsPage(data, state.workspace === 'demo') };
  root.innerHTML = `<div class="main-shell streamlined-shell ${['quotes','rs2','doklad'].includes(state.route) ? 'spp-shell app-shell' : (state.route === 'spp' || state.route === 'tests') ? 'spp-shell' : state.route === 'home' ? 'calendar-shell home-shell' : state.route === 'calendar' ? 'calendar-shell' : ''}"><header class="topbar"><a class="brand" href="#home" aria-label="Spektra Servis — úvod"><span class="brand-mark">${SI_MARK}</span><span>SPEKTRA<small>SERVIS</small></span></a><div class="agenda-shell">${mainNavigation(state.route)}</div><div class="top-actions"><span class="save-state"><i></i>${e(cloudState.enabled?cloudState.status:(navigator.onLine?'Uložené v zariadení':'Offline · miestne dáta'))}</span>${moreNavigation()}</div></header>${state.workspace === 'demo' ? `<div class="demo-banner"><strong>UKÁŽKOVÉ ÚDAJE</strong><span>Toto nie sú skutoční zákazníci ani termíny.</span>${button('Späť k mojim dátam', 'exit-demo', '', 'btn ghost')}</div>` : `<div class="storage-banner">${icon('lock')}<span>${e(cloudState.enabled?cloudState.status:"Synchronizácia nie je zapnutá. Údaje sú uložené v tomto zariadení.")}</span><button class="text-link" data-action="route-settings">Nastavenia</button></div>`}<main id="main-content">${state.route==='jobs'?'':agendaOptions(state.route,state.filter)}${(pages[state.route] || pages.home)!()}</main><footer class="app-footer"><span>Spektra Servis <b>v${APP_VERSION}</b></span><span>${state.workspace === 'demo' ? 'Oddelená ukážka' : 'Pracovný priestor'} · ${e(routes.find(r=>r[0]===state.route)?.[1]||'Nastavenia')}</span></footer></div>`;
  if((state.route==='calendar'||state.route==='home')&&calendarPosition){const grid=document.querySelector<HTMLElement>('.time-calendar');if(grid){grid.scrollTop=calendarPosition.top;grid.scrollLeft=grid.dataset.mode===calendarPosition.mode?calendarPosition.left:0;}}
  else if(state.route==='calendar'||state.route==='home')revealSelectedDay();
}
/** On a narrow screen the week is wider than the viewport: bring the selected day and the working morning into view. */
function revealSelectedDay(): void {
  const grid=document.querySelector<HTMLElement>('.time-calendar'); if(!grid)return;
  const day=grid.querySelector<HTMLElement>('.time-head .is-selected')||grid.querySelector<HTMLElement>('.time-head .is-today');
  const heads=[...grid.querySelectorAll<HTMLElement>('.time-head button')];
  if(day&&grid.scrollWidth>grid.clientWidth+4){
    // Align to whole columns, keeping the day before the selected one visible for context.
    const axis=grid.querySelector<HTMLElement>('.time-head>span')?.offsetWidth||42;
    const visible=Math.max(1,Math.floor((grid.clientWidth-axis)/day.offsetWidth));
    const first=Math.max(0,Math.min(heads.indexOf(day)-1,heads.length-visible));
    grid.scrollLeft=Math.max(0,(heads[first]?.offsetLeft||axis)-axis);
  }
  const index=day?heads.indexOf(day):-1;
  const events=index<0?[]:[...(grid.querySelectorAll<HTMLElement>('.time-day')[index]?.querySelectorAll<HTMLElement>('.time-event')||[])];
  if(events.length&&grid.scrollHeight>grid.clientHeight+4)grid.scrollTop=Math.max(0,Math.floor((Math.min(...events.map(el=>el.offsetTop))-36)/72)*72);
}
setManualRefresh(() => { if (state.route === 'knowledge') render(); });
async function commit(next: Data, expected = data.revision): Promise<void> {
  if (busy || syncBusy) throw new Error('Počkajte na dokončenie ukladania / synchronizácie.'); busy = true;
  const submit = dialog.querySelector<HTMLButtonElement>('[type=submit]'); if (submit) submit.disabled = true;
  try { const clean = await save(state.workspace, next, expected); data = clean; googlePending=true; render(); if(state.workspace==='real')setTimeout(()=>void syncTick(),700); } finally { busy = false; if (submit) submit.disabled = false; }
}
function canClose(): boolean { return !busy && (!dirty || confirm('Zahodiť neuložené zmeny vo formulári?')); }
function closeEditor(): boolean { if (!canClose()) return false; dialog.close(); editor = null; pendingEditor = null; dirty = false; return true; }
function openEditor(type: EditorType, id = '', extra: Partial<Editor> = {}): void {
  if (dialog.open && !closeEditor()) return;
  if ((type === 'device') && !data.customers.some(c => !c.archived) && !id) { pendingEditor = { type, extra }; message('Najprv uložte zákazníka. Potom pokračujeme v rozpracovanom formulári.'); type = 'customer'; }
  editor = { type, id, revision: data.revision, ...extra }; dirty = false;
  const view = editorContent(editor, data);
  dialog.innerHTML = `<form id="entity-form"><div class="modal-head"><div><span class="eyebrow">SPEKTRA SERVIS</span><h2 id="editor-title">${e(view.title)}</h2></div><button type="button" class="icon-btn" data-action="close-editor" aria-label="Zavrieť formulár">${icon('close')}</button></div><div class="modal-body"><div id="form-error" class="form-error" role="alert" hidden></div>${view.content}${view.tools ? '<div class="editor-tools">' + view.tools + '</div>' : ''}</div><div class="modal-footer"><span class="tiny muted">Uloženie iba v tomto zariadení</span>${button('Zrušiť', 'close-editor', '', 'btn secondary')}<button class="btn primary" type="submit">${icon('check')}<span>Uložiť</span></button></div></form>`;
  dialog.showModal(); dialog.querySelector<HTMLInputElement>('input,select,textarea')?.focus();
}
function text(form: FormData, key: string): string { return String(form.get(key) || '').trim(); }
async function saveEditor(form: HTMLFormElement): Promise<void> {
  if (!editor) return;
  const f = new FormData(form), s = (key: string) => text(f, key), next = structuredClone(data), now = new Date().toISOString();
  const common = { ...stamp(), updatedAt: now };
  if (editor.type === 'customer') {
    const old = data.customers.find(x => x.id === editor!.id);
    const row: Customer = { ...(old || common), updatedAt: now, name: s('name'), company: s('company'), ico:s('ico'), dic:s('dic'), icDph:s('icDph'), phone: s('phone'), email: s('email'), address: s('address'), notes: s('notes'), archived: old?.archived || false };
    if(f.has('noReminders'))row.noReminders=true;else if(old?.noReminders)row.noReminders=false;
    const duplicate=!old&&next.customers.find(x=>sameCustomer(x,row));
    next.customers = old ? next.customers.map(x => x.id === old.id ? row : x) : duplicate ? next.customers.map(x=>x.id===duplicate.id?{...x,...row,id:x.id,createdAt:x.createdAt}:x) : [...next.customers, row];
  }
  if (editor.type === 'device') {
    const old = data.devices.find(x => x.id === editor!.id);
    if (old && old.customerId !== s('customerId') && data.jobs.some(j => j.deviceId === old.id)) throw new Error('Zariadenie s históriou nemožno presunúť k inému zákazníkovi. Vytvorte novú kartu.');
    const row: Device = { ...(old || common), updatedAt: now, customerId: s('customerId'), type: s('type') as Device['type'], manufacturer: s('manufacturer'), model: s('model'), serial: s('serial'), location: s('location'), nextService: s('nextService'), notes: s('notes'), archived: old?.archived || false };
    next.devices = old ? next.devices.map(x => x.id === old.id ? row : x) : [...next.devices, row];
  }
  if (editor.type === 'job') {
    const old = data.jobs.find(x => x.id === editor!.id), start = f.has('startDate') ? (s('startDate') ? toUtc(s('startDate') + 'T' + (s('startTime') || '08:00')) : '') : s('start') ? toUtc(s('start')) : '';
    let customerId = s('customerId');
    if(!customerId)throw Error('Vyberte zákazníka zo zhôd pod poľom alebo vytvorte nový kontakt.');
    if (customerId === '__new__') {
      if (!s('newCustomerName')) throw new Error('Vyplňte meno nového zákazníka.');
      const customer: Customer = { ...stamp(), name: s('newCustomerName'), company: s('newCustomerCompany'), ico:'', dic:'', icDph:'', phone: s('newCustomerPhone'), email: s('newCustomerEmail'), address: s('newCustomerAddress'), notes: '', archived: false };
      const duplicate=next.customers.find(x=>sameCustomer(x,customer));
      if(duplicate){customerId=duplicate.id;Object.assign(duplicate,{name:customer.name||duplicate.name,company:customer.company||duplicate.company,phone:customer.phone||duplicate.phone,email:customer.email||duplicate.email,address:customer.address||duplicate.address,updatedAt:now,archived:false});}
      else{next.customers.push(customer);customerId=customer.id;}
    }
    const row: Job = { ...(old || common), updatedAt: now, number: old?.number || nextNumber(data, today().slice(0, 4)), customerId, deviceId: s('customerId') === '__new__' ? '' : s('deviceId'), title: s('title'), kind: (s('kind') || 'servis') as Job['kind'], status: (s('status') === 'auto' ? (start ? 'planned' : 'new') : s('status')) as Job['status'], start, duration: Number(s('duration')), address: s('address') || (s('customerId') === '__new__' ? s('newCustomerAddress') : ''), issue: s('issue'), resolution: f.has('resolution') ? s('resolution') : old?.resolution || '', result: (s('result') || old?.result || 'pending') as Job['result'], payment: (s('payment') || old?.payment || 'unpaid') as Job['payment'], amount: !f.has('amount') ? (old?.amount ?? null) : s('amount') === '' ? null : Number(s('amount')), version: (old?.version ?? -1) + 1 };
    row.customerNotifications=f.get('customerNotifications')==='on';
    if(row.customerNotifications&&!next.customers.find(c=>c.id===row.customerId)?.email)throw Error('Pre pozvánku a pripomienku doplňte e-mail zákazníka.');
    if(editor.googleEventId)row.googleEvent={calendarId:googleSyncState().calendarId,eventId:editor.googleEventId};
    const overlap = conflicts(row, data.jobs); if (overlap.length && !confirm('Termín sa prekrýva so zákazkou ' + overlap.map(j => j.number).join(', ') + '. Uložiť aj napriek prekryvu?')) return;
    next.jobs = old ? next.jobs.map(x => x.id === old.id ? row : x) : [...next.jobs, row];
    if(row.status==='done'&&old?.status!=='done'&&f.has('annualService'))next.devices=next.devices.map(d=>d.id===row.deviceId?{...d,nextService:nextServiceAfter(d,row),updatedAt:now}:d);
  }
  if (editor.type === 'tip') {
    const old = data.tips.find(x => x.id === editor!.id);
    const row: Tip = { ...(old || common), updatedAt: now, title: s('title'), category: s('category') as Tip['category'], manufacturer: s('manufacturer'), model: s('model'), code: s('code'), symptoms: s('symptoms'), solution: s('solution'), source: s('source'), verification: s('verification') as Tip['verification'], verifiedAt: s('verifiedAt'), jobId: old?.jobId || editor.sourceJobId || '' };
    next.tips = old ? next.tips.map(x => x.id === old.id ? row : x) : [...next.tips, row];
  }
  if (editor.type === 'settings') next.settings = { ...next.settings, technician: s('technician'), company: s('company'), baseAddress: s('baseAddress') };
  const continuation = editor.type === 'customer' ? pendingEditor : null;
  const newCustomerId = continuation ? next.customers[next.customers.length - 1]?.id : undefined;
  await commit(validateData(next), editor.revision); dirty = false; closeEditor(); message('Uložené v zariadení.');
  if (continuation && newCustomerId) openEditor(continuation.type, '', { ...continuation.extra, customerId: newCustomerId });
}
async function switchWorkspace(workspace: Workspace): Promise<void> {
  if(oneDriveBusy||syncBusy||fileBusy)throw Error('Počkajte na dokončenie prenosu.');
  if (dialog.open && !closeEditor()) return;
  const newData = await load(workspace);
  data = workspace === 'demo' && !newData.customers.length && !newData.jobs.length ? await save('demo', demoData(), newData.revision) : newData;
  state = { ...state, workspace, selectedCustomer: '', query: '', filter: '' }; nav('home');
}
async function act(action: string, el: HTMLElement): Promise<void> {
  const id = el.dataset.id || '';
  if(syncBusy)throw Error('Práve prebieha synchronizácia, skúste o chvíľu.');
  if(action==='jobs-view'){state.filter=el.dataset.filter||'';render();return;}
  if(action==='lookup-company'){
    const form=dialog.querySelector<HTMLFormElement>('#entity-form');if(!form)throw Error('Formulár nie je otvorený.');
    const ico=form.elements.namedItem('ico') as HTMLInputElement|null;if(!ico)throw Error('Pole IČO sa nenašlo.');
    el.setAttribute('aria-busy','true');(el as HTMLButtonElement).disabled=true;
    try{const company=await companyByIco(ico.value);const set=(name:string,value:string)=>{const input=form.elements.namedItem(name) as HTMLInputElement|null;if(input&&value){input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}};set('ico',company.ico);set('company',company.name);set('dic',company.dic);set('icDph',company.icDph);set('address',company.address);dirty=true;const status=form.querySelector<HTMLElement>('.company-lookup-status');if(status)status.textContent='Firma bola načítaná. Pred uložením skontrolujte názov, adresu a daňové údaje.';message('Firemné údaje boli doplnené podľa IČO.');}
    finally{el.removeAttribute('aria-busy');(el as HTMLButtonElement).disabled=false;}return;
  }
  if (action === 'job-new-contact') {
    const customer = dialog.querySelector<HTMLSelectElement>('#job-customer');
    if (customer && customer.value !== '__new__') {
      customer.value = '__new__';
      customer.dispatchEvent(new Event('change', { bubbles: true }));
    }
    dialog.querySelector<HTMLInputElement>('[name=newCustomerName]')?.focus();
    return;
  }
  if(action==='picker-edit-contact'){openEditor('customer',id);return;}
  if(action==='picker-contact'){
    const customer=data.customers.find(c=>c.id===id&&!c.archived);if(!customer)return;
    const select=dialog.querySelector<HTMLSelectElement>('select[name=customerId]');if(select){select.value=customer.id;select.dispatchEvent(new Event('change',{bubbles:true}));}
    const input=dialog.querySelector<HTMLInputElement>('#customer-picker');if(input){input.value=customer.name||customer.company;input.setCustomValidity('');input.setAttribute('aria-expanded','false');}
    const host=dialog.querySelector<HTMLElement>('#customer-picker-results');if(host){host.hidden=true;host.replaceChildren();}
    dirty=true;return;
  }
  if(action==='job-pick-contact'){
    const customer=data.customers.find(c=>c.id===id);if(!customer)return;
    const select=dialog.querySelector<HTMLSelectElement>('#job-customer');if(select){select.value=customer.id;select.dispatchEvent(new Event('change',{bubbles:true}));}
    const input=dialog.querySelector<HTMLInputElement>('#customer-picker');if(input){input.value=customer.name||customer.company;input.setCustomValidity('');input.setAttribute('aria-expanded','false');}
    const host=dialog.querySelector<HTMLElement>('#customer-picker-results');if(host){host.hidden=true;host.replaceChildren();}
    dirty=true;return;
  }
  if(action==='job-files'){if(dirty)throw Error('Najskôr uložte zákazku.');if(!closeEditor())return;nav('files');const select=document.querySelector<HTMLSelectElement>('#attachment-form select');if(select)select.value=id;return;}
  if(action.startsWith('sync-')||action.startsWith('files-')){await cloudAction(action,id);return;}
  if (action.startsWith('onedrive-')) {
    if(state.workspace!=='real')throw Error('OneDrive je dostupný iba vo vlastnom pracovnom priestore.');
    if(dirty||busy||fileBusy)throw Error('Najskôr uložte rozpracovaný formulár.');
    if(oneDriveBusy)throw Error('Počkajte na dokončenie požiadavky OneDrive.');oneDriveBusy=true;
    const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-action^="onedrive-"]'));buttons.forEach(b=>b.disabled=true);
    try {
      if(action==='onedrive-config-save'){await saveOneDriveClientId(document.querySelector<HTMLInputElement>('#onedrive-client-id')?.value||'');message('Nastavenie uložené. Kliknite Pripojiť OneDrive.');}
      if(action==='onedrive-connect'){await connectOneDrive();message('OneDrive bol pripojený. Teraz môžete uložiť zálohu.');}
      if(action==='onedrive-disconnect'){await disconnectOneDrive();message('Relácia odpojená. Zálohy zostali v OneDrive.');}
      if(action==='onedrive-backup'){
        const input=document.querySelector<HTMLInputElement>('#onedrive-password'),password=input?.value||'';if(input)input.value='';
        const next=structuredClone(data),revision=data.revision;next.lastBackup=new Date().toISOString();
        const name=await uploadOneDriveBackup(next,password);
        if(state.workspace==='real'&&data.revision===revision)await commit(next,revision);
        message('Šifrovaná záloha uložená: '+name);
      }
      render();
    }finally{oneDriveBusy=false;buttons.forEach(b=>b.disabled=false);}return;
  }
  if (action === 'open-quotes' || action === 'open-rs2') { window.open(APPS[action === 'open-quotes' ? 'quotes' : 'rs2'], '_blank', 'noopener,noreferrer'); return; }
  if(action==='stock-category-clear'){stockView.category='';stockView.page=0;stockView.result=null;render();return;}
  if(['stock-refresh','stock-prev','stock-next'].includes(action)){if(action==='stock-prev')stockView.page=Math.max(0,stockView.page-1);if(action==='stock-next')stockView.page++;if(action!=='stock-refresh')stockView.result=null;void refreshStocks();return;}
  if (action === 'import-commerce') {
    if (state.workspace !== 'real') throw Error('Prenos je dostupný iba v skutočnom pracovnom priestore.');
    if (integrationBusy) throw Error('Dokončite prebiehajúce prepojenie.');
    integrationBusy=true;
    try {
      const result=await openIntegration('quotes','catalog') as {contacts:unknown;stocks:unknown};
      if(state.workspace!=='real') throw Error('Pracovný priestor sa zmenil. Prenos zopakujte.');
      const next=structuredClone(data), count=next.customers.length;
      next.customers=mergeContacts(next.customers,result.contacts); next.stocks=mergeStockCatalog(next.stocks||[],mapStocks(result.stocks));next.catalogImportedAt=new Date().toISOString();
      await commit(next);message(`Prenesených ${next.stocks.length} skladových kariet a ${next.customers.length-count} nových kontaktov.`);
    } finally {integrationBusy=false;} return;
  }
  if(action==='job-montage') {
    const job=data.jobs.find(j=>j.id===id);if(!job)throw Error('Zákazka sa nenašla.');
    if(dirty)throw Error('Najskôr uložte rozpracované zmeny.');
    openEditor('job','',{customerId:job.customerId,deviceId:job.deviceId,kind:'montaz',title:'Montáž — '+(job.title.replace(/^obhliadka\s*[—–:-]*\s*/i,'')||job.title),address:job.address,issue:`Podľa schválenej ponuky ${job.documents?.quote?.number||''} zo zákazky ${job.number}.`.replace('  ',' ')});return;
  }
  if(action==='job-quotes'||action==='job-rs2'||action==='job-inspection') {
    if(dirty)throw Error('Najskôr uložte rozpracované zmeny.');
    if(state.workspace!=='real')throw Error('Ukážkové zákazky sa neprenášajú.');
    const job=data.jobs.find(j=>j.id===id);if(!job)throw Error('Zákazka sa nenašla.');
    const target=action==='job-rs2'?'rs2':'quotes',inspection=action==='job-inspection';
    if(dialog.open&&!closeEditor())return;
    nav(target);
    const frame=document.querySelector<HTMLIFrameElement>(`.module-frame[data-agenda="${target}"]`)||undefined;
    message(`Otváram ${inspection?'obhliadku':target==='quotes'?'Cenové ponuky':'RS2'} k zákazke ${job.number}…`);
    const result=await openIntegration(target,inspection?'inspection':'prefill',{job,customer:data.customers.find(c=>c.id===job.customerId),device:data.devices.find(d=>d.id===job.deviceId)},frame);
    message((result as {opened?:boolean}|null)?.opened?`Otvorený dokument zákazky ${job.number}.`:'Údaje boli predvyplnené. Dokončite a uložte dokument.');return;
  }
  if(action==='cost-job') {if(dirty)throw Error('Najskôr uložte zákazku.');if(!closeEditor())return;costJobId=id;costRevision=data.revision;costLines=structuredClone(data.jobs.find(j=>j.id===id)?.costing||[]);showCost();return;}
  if(action==='cost-add'||action==='cost-remove'||action==='cost-labor'||action==='cost-transport') {
    costLines=readCostRows(dialog.querySelector<HTMLFormElement>('#cost-form')!,costLines);
    if(action==='cost-remove')costLines.splice(Number(el.dataset.index),1);
    else {const stock=(data.stocks||[]).find(s=>s.id===id);if(action==='cost-add'&&!stock)throw Error('Skladová karta sa nenašla.');
      costLines.push({id:crypto.randomUUID(),stockId:stock?.id||'',code:stock?.code||'',name:stock?.name||(action==='cost-labor'?'Servisná práca':'Doprava'),unit:stock?.unit||(action==='cost-labor'?'hod':'km'),kind:action==='cost-labor'?'labor':action==='cost-transport'?'transport':'material',qty:1,sale:stock?.sale??0,cost:stock?.cost??null,vat:stock?.vat??23});
      if(stock?.sale===null)message('Karta nemá predajnú cenu. Doplňte ju pred uložením.',true);
      if(stock?.vat===null)message('DPH nebola v karte určená. Predvyplnených 23 % skontrolujte.');
    }dirty=true;showCost();return;
  }
  if(action.startsWith('google-server-')){await googleServerAction(action,id);return;}
  if(action==='google-open-job'){
    if(dirty)throw Error('Najskôr uložte zmeny zákazky.');
    window.open(googleUrl(googleLink(id)?.event_snapshot),'_blank','noopener,noreferrer');return;
  }
  if(action==='google-view-event'){showGoogleEvent(id);return;}
  if(action==='google-event-close'){document.querySelector<HTMLDialogElement>('#google-event-dialog')?.close();return;}
  if(action==='google-event-new'){
    const ev=googleSyncState().events.find(e=>e.id===id),range=ev&&eventRange(ev);
    if(!ev||!range||ev.start?.date||range.duration>1440)throw Error('Pre zákazku zvoľte časový termín do 24 hodín.');
    document.querySelector<HTMLDialogElement>('#google-event-dialog')?.close();openEditor('job','',{googleEventId:id,googleStart:range.start,googleDuration:range.duration,googleTitle:ev.summary,googleAddress:ev.location});return;
  }

  if (action === 'manual-delete' && state.workspace === 'real') return deleteManual(id);
  if (action === 'job-when') {
    const date = dialog.querySelector<HTMLInputElement>('[name=startDate]'), time = dialog.querySelector<HTMLInputElement>('[name=startTime]');
    if (date && time) {
      const when = el.dataset.when;
      if (when === 'none') { date.value = ''; time.value = ''; }
      else { const base = new Date(today() + 'T12:00:00Z'); if (when === 'tomorrow') base.setUTCDate(base.getUTCDate() + 1); date.value = base.toISOString().slice(0, 10); if (!time.value) time.value = '08:00'; }
      updateWhenLabel(); dirty = true; (when === 'none' ? date : time).focus();
    }
    return;
  }
  if (action === 'set-theme') { setThemeChoice((el.dataset.themeChoice || 'auto') as ThemeChoice); for (const b of document.querySelectorAll<HTMLElement>('[data-action="set-theme"]')) { const on = b.dataset.themeChoice === el.dataset.themeChoice; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); } return; }
  if (action.startsWith('route-')) { if (dialog.open && !closeEditor()) return; nav(action.slice(6)); return; }
  if (action === 'new-customer') return openEditor('customer');
  if (action === 'new-device') return openEditor('device');
  if (action === 'new-job') return openEditor('job');
  if (action === 'new-job-slot') {
    const day = el.dataset.date || state.date;
    state.date = day; state.month = day.slice(0, 7);
    return openEditor('job', '', { day, time: el.dataset.time || '09:00' });
  }
  if (action === 'new-job-day') return openEditor('job', '', { day: state.date });
  if (action === 'new-tip') return openEditor('tip');
  if (action === 'edit-settings') return openEditor('settings');
  if (action.startsWith('edit-')) return openEditor(action.slice(5) as EditorType, id);
  if (action === 'close-editor') { closeEditor(); return; }
  if (action === 'customer-tab') { state.customerTab = el.dataset.tab || 'customers'; state.query = ''; state.filter = ''; render(); }
  if (action === 'knowledge-tab') { state.knowledgeTab = el.dataset.tab || 'all'; state.query = ''; render(); }
  if (action === 'customer-history') { state.selectedCustomer = id; nav('jobs'); }
  if (action === 'clear-customer') { state.selectedCustomer = ''; render(); }
  if (action === 'device-for-customer') return openEditor('device', '', { customerId: id });
  if (action === 'service-reminders') { nav('customers'); state.customerTab = 'reminders'; render(); }
  if (action === 'service-plan') { const d = data.devices.find(d => d.id === id); if (d) openEditor('job', '', { customerId: d.customerId, deviceId: id, day: today(), kind: 'servis', title: 'Ročný servis — ' + deviceName(d) }); }
  if (action === 'service-mail' || action === 'service-mail-done') {
    const r = dueReminders(data).find(r => r.device.id === id); if (!r || r.state !== 'ready') throw Error('Výzva už nie je na odoslanie. Zoznam sa obnovil.');
    const mail = reminderMail(r), due = r.device.nextService, to = r.customer.email.trim(), gmail = state.workspace === 'real' && googleSyncState().serviceMail;
    if (action === 'service-mail' && !gmail) { location.href = mailtoLink(to, mail); message('Po odoslaní ťuknite na „Už som odoslal“.'); return; }
    if (action === 'service-mail') { if (!confirm('Odoslať výzvu na servis na ' + to + '?')) return; await googleAction('service_mail', { deviceId: id, due, to, ...mail }); }
    const next = structuredClone(data);
    next.devices = next.devices.map(d => d.id === id ? { ...d, updatedAt: new Date().toISOString(), serviceNotice: { due, sentAt: new Date().toISOString(), to, via: gmail ? 'gmail' : 'mail' } } : d);
    await commit(validateData(next), data.revision); message(gmail ? 'Výzva odoslaná na ' + to + '.' : 'Zapísané ako odoslané.');
  }
  if (action === 'job-for-device') { const d = data.devices.find(d => d.id === id); if (d) openEditor('job', '', { customerId: d.customerId, deviceId: id, day: today() }); }
  if (action === 'tip-from-job') return openEditor('tip', '', { sourceJobId: id });
  if (action === 'archive-customer' || action === 'archive-device') {
    if (dirty) throw new Error('Najskôr uložte úpravy formulára alebo ho zavrite bez uloženia.');
    const key = action === 'archive-customer' ? 'customers' : 'devices', next = structuredClone(data), row = next[key].find(x => x.id === id);
    if (row && confirm(row.archived ? 'Obnoviť záznam do aktívnej evidencie?' : 'Archivovať záznam? História aj súvisiace zákazky zostanú zachované.')) { row.archived = !row.archived; row.updatedAt = new Date().toISOString(); await commit(next, editor?.revision ?? data.revision); dirty = false; closeEditor(); message('Záznam bol aktualizovaný.'); }
  }
  if (action === 'select-day') { state.date = el.dataset.date || today(); render(); }
  if (action === 'calendar-full') { const on = !document.documentElement.classList.contains('calendar-full'); document.documentElement.classList.toggle('calendar-full', on); try { localStorage.setItem('spektra-calendar-full', on ? '1' : '0'); } catch { /* storage may be unavailable */ } el.closest('details')?.removeAttribute('open'); return; }
  if (action === 'calendar-mode') { if (state.route === 'home') { state.route = 'calendar'; location.hash = 'calendar'; } state.calendarMode = ['day','week','month'].includes(el.dataset.mode||'') ? el.dataset.mode! : 'week'; state.month = state.date.slice(0, 7); render(); }
  if (action === 'calendar-today') { state.date = today(); state.month = today().slice(0, 7); render(); }
  if (action === 'calendar-prev' || action === 'calendar-next') {
    const step = action === 'calendar-next' ? 1 : -1;
    if (state.route === 'home') state.date = addDays(state.date, step * 7);
    else if (state.calendarMode === 'day') state.date=addDays(state.date,step);
    else if (state.calendarMode === 'week') state.date = addDays(state.date, step * 7);
    else { const d = new Date(state.month + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + step); state.date = d.toISOString().slice(0, 10); }
    state.month = state.date.slice(0, 7); render();
  }
  if (action === 'google-job' || action === 'ics-job') {
    if (dirty) throw new Error('Najskôr uložte zmeny zákazky. Prenáša sa iba uložená verzia.');
    const j = data.jobs.find(j => j.id === id); if (!j?.start) throw new Error('Najprv nastavte termín.');
    if (action === 'google-job') { window.open(googleCalendarUrl(j, data.customers.find(c => c.id === j.customerId)), '_blank', 'noopener,noreferrer'); message('V Google potvrďte uloženie a nastavte pripomienku. Nejde o synchronizáciu.'); }
    else download(j.number + '.ics', makeIcs([j], data.customers), 'text/calendar;charset=utf-8');
  }
  if (action === 'export-calendar') { if (!data.jobs.some(j => j.start && j.status !== 'cancelled')) throw new Error('Nie sú naplánované žiadne udalosti na export.'); download('Spektra-kalendar.ics', makeIcs(data.jobs, data.customers), 'text/calendar;charset=utf-8'); message('Export pripravený. Opakovaný import môže v Google vytvoriť duplicity.'); }
  if (action === 'export-backup') {
    const password = document.querySelector<HTMLInputElement>('#backup-password')?.value || '';
    if (!password && !confirm('Export bez hesla obsahuje čitateľné osobné údaje. Pokračovať?')) return;
    const next = structuredClone(data); next.lastBackup = new Date().toISOString();
    const content = await exportBackup(next, password);
    download(`Spektra-${state.workspace}-${today()}.${password ? 'spektra' : 'json'}`, content);
    await commit(next); message('Záloha bola pripravená na stiahnutie. Overte, že sa súbor skutočne uložil.');
  }
  if (action === 'preview-backup') {
    const file = document.querySelector<HTMLInputElement>('#restore-file')?.files?.[0]; if (!file) throw new Error('Vyberte súbor zálohy.');
    if (file.size > 25 * 1024 * 1024) throw new Error('Súbor je väčší ako 25 MB.');
    const restored = await importBackup(await file.text(), document.querySelector<HTMLInputElement>('#restore-password')?.value || '');
    const question = `Záloha obsahuje ${restored.customers.length} zákazníkov, ${restored.devices.length} zariadení, ${restored.jobs.length} zákaziek a ${restored.tips.length} poznatkov.\n\nNahradí všetky údaje v ${state.workspace === 'real' ? 'skutočnom' : 'ukážkovom'} priestore. Pred pokračovaním majte uloženú aktuálnu zálohu. Nahradiť údaje?`;
    if (confirm(question)) { await commit(restored); message('Záloha bola obnovená.'); }
  }
  if (action === 'persist-storage') { const ok = await navigator.storage?.persist?.(); message(ok ? 'Prehliadač povolil trvalé úložisko. Zálohovanie je stále potrebné.' : 'Prehliadač trvalé úložisko nepovolil. Pravidelne exportujte zálohu.'); }
  if (action === 'enter-demo') await switchWorkspace('demo');
  if (action === 'exit-demo') await switchWorkspace('real');
  if (action === 'install') {
    if (installPrompt) { await installPrompt.prompt(); installPrompt = undefined; }
    else message(location.protocol === 'file:' ? 'Na inštaláciu na plochu treba HTTPS nasadenie. Lokálny HTML súbor môžete otvárať priamo.' : (matchMedia('(display-mode: standalone)').matches ? 'Aplikácia je už nainštalovaná – otvárate ju z plochy.' : /Android/i.test(navigator.userAgent) ? 'Otvorte spektra-servis.vercel.app priamo v Chrome (nie z inej aplikácie), potom menu ⋮ → Pridať na plochu / Inštalovať aplikáciu. Ak ikona už na ploche je, aplikácia je nainštalovaná.' : 'iPhone: v Safari Zdieľať → Pridať na plochu. Počítač: v Chrome ikona inštalácie v adresnom riadku.'));
  }
  if (action === 'apply-update') { if (dirty || busy) throw new Error('Najprv uložte rozpracovaný formulár.'); waitingWorker?.postMessage({ type: 'SKIP_WAITING' }); }
}

document.addEventListener('click', event => { const el = (event.target as Element)?.closest<HTMLElement>('[data-action]'); if (el && ready) { event.preventDefault(); void act(el.dataset.action || '', el).catch(fail); } });
dialog.addEventListener('cancel', event => { event.preventDefault(); closeEditor(); });
dialog.addEventListener('input', () => { dirty = true; });
dialog.addEventListener('change', () => { dirty = true; });
document.addEventListener('invalid', event => { const details = (event.target as HTMLElement).closest('details'); if (details) details.open = true; }, true);
document.addEventListener('submit', event => { if ((event.target as HTMLElement).id === 'manual-form') { event.preventDefault(); if (state.workspace === 'real') void uploadManual(event.target as HTMLFormElement).then(()=>enqueueManuals()).catch(fail); return; } if ((event.target as HTMLElement).id === 'entity-form') { event.preventDefault(); void saveEditor(event.target as HTMLFormElement).catch(fail); } });
function updateWhenLabel(): void {
  const label = dialog.querySelector<HTMLElement>('#job-when-label');
  if (label) label.textContent = whenLabel(dialog.querySelector<HTMLInputElement>('[name=startDate]')?.value || '', dialog.querySelector<HTMLInputElement>('[name=startTime]')?.value || '');
}
document.addEventListener('input', event => {
  const minutes = event.target as HTMLElement;
  if (minutes instanceof HTMLInputElement && minutes.name === 'duration') for (const chip of dialog.querySelectorAll<HTMLInputElement>('[name=durationPreset]')) chip.checked = chip.value === minutes.value;
  if (minutes instanceof HTMLInputElement && (minutes.name === 'startDate' || minutes.name === 'startTime')) updateWhenLabel();
  const el = event.target as HTMLInputElement;
  if (el.id === 'page-search') { const pos = el.selectionStart; state.query = el.value; render(); const replacement = document.querySelector<HTMLInputElement>('#page-search'); replacement?.focus(); if (replacement && pos !== null) { try { replacement.setSelectionRange(pos, pos); } catch { /* input type support */ } } }
  if(el.id==='contact-name-search'){
    const host=dialog.querySelector<HTMLElement>('#contact-name-results');if(!host)return;const q=normalize(el.value).trim();
    if(q.length<3){host.hidden=true;host.replaceChildren();el.setAttribute('aria-expanded','false');return;}
    const tokens=q.split(/\s+/),rows=data.customers.filter(c=>!c.archived&&c.id!==editor?.id&&tokens.every(t=>normalize([c.name,c.company].join(' ')).includes(t))).slice(0,20);
    host.innerHTML=rows.map(c=>button(c.name||c.company,'picker-edit-contact','','btn secondary',`data-id="${e(c.id)}"`)+'<small>'+e([c.phone,c.address].filter(Boolean).join(' • '))+'</small>').join('')||'<small>Žiadna zhoda v adresári. Môžete uložiť nový kontakt.</small>';host.hidden=false;el.setAttribute('aria-expanded','true');return;
  }
  if(el.id==='customer-picker'){
    const host=dialog.querySelector<HTMLElement>('#customer-picker-results'),selected=dialog.querySelector<HTMLSelectElement>('select[name=customerId]');if(!host||!selected)return;
    selected.value='';selected.dispatchEvent(new Event('change',{bubbles:true}));
    el.required=true;el.setCustomValidity('Vyberte zákazníka zo zhôd pod poľom.');
    const q=normalize(el.value).trim();
    if(q.length<3){host.hidden=true;host.replaceChildren();el.setAttribute('aria-expanded','false');return;}
    const tokens=q.split(/\s+/),rows=data.customers.filter(c=>!c.archived&&tokens.every(t=>normalize([c.name,c.company].join(' ')).includes(t))).slice(0,20);
    host.innerHTML=rows.map(c=>button(c.name||c.company,'picker-contact','','btn secondary',`data-id="${e(c.id)}"`)+'<small>'+e([c.company,c.phone,c.address].filter(Boolean).join(' • '))+'</small>').join('')||'<small>Žiadna zhoda v adresári. Použite Nový kontakt alebo pridajte zákazníka v adresári.</small>';
    host.hidden=false;el.setAttribute('aria-expanded','true');return;
  }
  if(el.name==='newCustomerName'){
    const host=dialog.querySelector<HTMLElement>('#job-contact-suggestions'),q=normalize(el.value);if(!host)return;
    if(q.length<3){host.hidden=true;host.replaceChildren();return;}
    const rows=data.customers.filter(c=>!c.archived&&normalize([c.name,c.company,c.phone,c.email,c.address].join(' ')).includes(q)).slice(0,10);
    host.innerHTML=rows.map(c=>button(c.name||c.company,'job-pick-contact','', 'btn secondary',`data-id="${e(c.id)}"`)+'<small>'+e([c.phone,c.email,c.address].filter(Boolean).join(' • '))+'</small>').join('')||'<small>Kontakt sa nenašiel. Uloží sa nový.</small>';host.hidden=false;
  }
});
document.addEventListener('change', event => {
  const el = event.target as HTMLSelectElement;
  if(el.matches('[data-stock-category]')){stockView.category=el.value;stockView.page=0;stockView.result=null;render();return;}
  if(el.id==='google-server-calendar'&&el.value){void (async()=>{if(!cloudState.enabled)throw Error('Najskôr zapnite synchronizáciu pracovného priestoru.');await googleAction('select',{calendarId:el.value});render();await googleTick(true);message('Hlavný Google kalendár je pripojený.');})().catch(fail);}
  if (el.id === 'manual-filter') manualFilter(el.value);
  if (el.id === 'job-filter' || el.id === 'customer-filter') { state.filter = el.value; render(); }
  if (el.matches('[name=durationPreset]')) { const minutes = dialog.querySelector<HTMLInputElement>('[name=duration]'); if (minutes) minutes.value = el.value; }
  if (el.matches('[name=startDate],[name=startTime]')) updateWhenLabel();
  if (el.id === 'job-customer') {
    const fields = dialog.querySelector<HTMLFieldSetElement>('#job-new-customer');
    if (fields) { fields.hidden = el.value !== '__new__'; fields.disabled = fields.hidden; }
    dialog.querySelector('[data-action="job-new-contact"]')?.setAttribute('aria-expanded', String(el.value === '__new__'));

    const search=dialog.querySelector<HTMLInputElement>('#customer-picker');if(search){search.required=el.value!=='__new__';search.setCustomValidity('');if(el.value==='__new__'){search.value='';search.setAttribute('aria-expanded','false');const host=dialog.querySelector<HTMLElement>('#customer-picker-results');if(host)host.hidden=true;}}
    const device = dialog.querySelector<HTMLSelectElement>('#job-device'); if (device) device.innerHTML = deviceOptions(data, el.value);
    const address = dialog.querySelector<HTMLInputElement>('[name=address]'); if (address) address.value = data.customers.find(c => c.id === el.value)?.address || '';
  }
  if(el.id==='device-customer'){const location=dialog.querySelector<HTMLInputElement>('[name=location]');if(location)location.value=data.customers.find(c=>c.id===el.value)?.address||'';}
  if (el.id === 'job-device') { const address = dialog.querySelector<HTMLInputElement>('[name=address]'), device = data.devices.find(d => d.id === el.value); if (address && device?.location) address.value = device.location; }
});
window.addEventListener('hashchange', () => { const route = location.hash.slice(1); if (route && state.route !== route) { if(sppDirty&&!confirm('SPP správa obsahuje neuložené zmeny. Opustiť ju bez uloženia?')){history.replaceState(null,'','#'+state.route);return;} sppDirty=false; if (dialog.open && !closeEditor()) { history.replaceState(null, '', '#' + state.route); return; } state.route = routes.some(r => r[0] === route) || route === 'settings' ? route : 'home'; state.query = ''; state.filter = ''; state.selectedCustomer = ''; render(); } });
window.addEventListener('beforeunload', event => { if (dirty || sppDirty || busy || oneDriveBusy || fileBusy || syncBusy) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('online', render); window.addEventListener('offline', render);
// Cenové ponuky hlásia číslo, stav a sumu dokumentov patriacich k zákazkám.
let pendingLinks:unknown[]=[],linkTimer:ReturnType<typeof setTimeout>|undefined;
async function flushLinks():Promise<void>{
 linkTimer=undefined;if(!pendingLinks.length)return;
 // Otvorený formulár by po zmene dát prišiel o možnosť uloženia, preto počká.
 if(!ready||busy||syncBusy||dialog.open||state.workspace!=='real'){linkTimer=setTimeout(()=>void flushLinks(),1500);return;}
 const batch=pendingLinks;pendingLinks=[];
 try{const next=applyJobLinks(data,batch);if(next)await commit(next);}
 catch(err){fail(err);}
}
window.addEventListener('message',event=>{
 const frame=document.querySelector<HTMLIFrameElement>('.module-frame[data-agenda="quotes"]');
 if(event.origin!==new URL(APPS.quotes).origin||!frame||event.source!==frame.contentWindow||event.data?.type!=='spektra-links'||!Array.isArray(event.data.links)||event.data.links.length>5000)return;
 pendingLinks.push(...event.data.links);linkTimer??=setTimeout(()=>void flushLinks(),300);
});
window.addEventListener('message',event=>{
 const frame=document.querySelector<HTMLIFrameElement>('.spp-frame,.tests-frame');
 if(event.origin!==location.origin||!frame||event.source!==frame.contentWindow||!event.data||typeof event.data!=='object')return;
 // The SPP and the pressure-test module speak the same protocol; only the collection differs.
 const tests=frame.classList.contains('tests-frame'),key:'sppReports'|'testReports'=tests?'testReports':'sppReports',label=tests?'Protokol skúšky':'SPP revízna správa';
 const reply=(payload:unknown)=>frame.contentWindow?.postMessage(payload,location.origin);
 const sppFail=(error:unknown)=>{reply({type:'spp-error',message:error instanceof Error?error.message:'Operácia SPP sa nepodarila.'});fail(error);};
 if(event.data.type==='spp-dirty'){sppDirty=!!event.data.dirty;return;}
 if(event.data.type==='spp-ready'){reply({type:'spp-state',customers:data.customers.filter(c=>!c.archived),reports:data[key]||[],settings:data.settings});return;}
 if(event.data.type==='spp-save-profile'&&!tests){
  void (async()=>{
   if(state.workspace!=='real')throw Error('Profil ukladajte vo vlastnom pracovnom priestore.');
   if(event.data.expectedProfile!==JSON.stringify(data.settings.sppProfile||null))throw Error('Profil bol medzitým zmenený. Skontrolujte aktuálne nastavenia a uložte ho znova.');
   const next=structuredClone(data);next.settings.sppProfile={version:1,values:event.data.values};
   const clean=validateData(next);await commit(clean);
   reply({type:'spp-profile-saved',profile:clean.settings.sppProfile});message('Opakované údaje SPP sú uložené pre ďalšie revízie.');
  })().catch(error=>reply({type:'spp-profile-error',message:error instanceof Error?error.message:'Profil sa nepodarilo uložiť.'}));return;
 }
 if(event.data.type==='spp-lookup-company'){void companyByIco(String(event.data.ico||'')).then(company=>reply({type:'spp-company',company})).catch(error=>reply({type:'spp-error',message:error instanceof Error?error.message:'Firma sa nenašla.'}));return;}
 if(event.data.type==='spp-delete'){
  const id=String(event.data.id||'');if(!/^[a-zA-Z0-9_-]+$/.test(id))return;
  void (async()=>{const next=structuredClone(data);next[key]=(next[key]||[]).filter(r=>r.id!==id);await commit(next);reply({type:'spp-deleted',id});message(label+' bol(a) odstránená.'.replace('bol(a)',tests?'bol':'bola'));})().catch(sppFail);return;
 }
 if(event.data.type==='spp-import'){
  void (async()=>{if(!Array.isArray(event.data.reports)||event.data.reports.length>500)throw Error('Neplatný alebo príliš veľký import SPP.');const next=structuredClone(data),map=new Map((next[key]||[]).map(r=>[r.id,r]));for(const input of event.data.reports){if(!input||typeof input!=='object')throw Error('Import SPP obsahuje neplatný záznam.');const id=String(input.id||crypto.randomUUID());map.set(id,{...input,id,customerId:next.customers.some(c=>c.id===input.customerId)?String(input.customerId):''});}next[key]=[...map.values()] as SppReport[];await commit(validateData(next));message(tests?'Import skúšok bol uložený.':'Import SPP bol uložený.');})().catch(sppFail);return;
 }
 if(event.data.type!=='spp-save')return;
 void (async()=>{
  if(state.workspace!=='real')throw Error((tests?'Protokoly skúšok':'SPP správy')+' ukladajte vo vlastnom pracovnom priestore.');
  const raw=event.data.report as Partial<SppReport>&{customer?:Partial<Customer>},now=new Date().toISOString();
  if(typeof raw.payload!=='string'||raw.payload.length>(tests?200000:120000))throw Error(label+' je príliš veľký alebo neplatný.');
  const next=structuredClone(data),customerInput=raw.customer||{};let customerId=String(raw.customerId||'');
  let customer=next.customers.find(c=>c.id===customerId);
  const customerName=String(raw.customerName||customerInput.name||customerInput.company||'').trim();
  if(event.data.saveCustomer&&customerName){
   if(!customer){const candidate:Customer={...stamp(),name:String(customerInput.name||customerName),company:String(customerInput.company||''),ico:String(customerInput.ico||''),dic:String(customerInput.dic||''),icDph:String(customerInput.icDph||''),phone:String(customerInput.phone||''),email:String(customerInput.email||''),address:String(customerInput.address||raw.address||''),notes:tests?'Vytvorené z protokolu tlakovej skúšky':'Vytvorené z revíznej správy SPP',archived:false};customer=next.customers.find(c=>sameCustomer(c,candidate));if(!customer){customer=candidate;next.customers.push(customer);}customerId=customer.id;}
   if(customer){for(const key of ['name','company','ico','dic','icDph','phone','email','address'] as const){const value=String(customerInput[key]||'').trim();if(value)customer[key]=value;}customer.updatedAt=now;}
  }
  const old=(next[key]||[]).find(r=>r.id===raw.id),base=old||stamp();
  if(old&&event.data.expectedUpdatedAt!==old.updatedAt)throw Error('Správa bola medzitým zmenená. Otvorte ju znova z databázy pred uložením.');
  const report:SppReport={...base,id:String(raw.id||base.id),createdAt:old?.createdAt||base.createdAt,updatedAt:now,reportNo:String(raw.reportNo||'').trim(),customerId,customerName,address:String(raw.address||customer?.address||''),inspectionDate:String(raw.inspectionDate||''),state:['draft','ready','issued'].includes(String(raw.state))?raw.state as SppReport['state']:'draft',payload:raw.payload};
  next[key]=old?(next[key]||[]).map(r=>r.id===old.id?report:r):[...(next[key]||[]),report];
  await commit(validateData(next));reply({type:'spp-saved',id:report.id,customerId:report.customerId,reportNo:report.reportNo,updatedAt:report.updatedAt});message(tests?'Protokol skúšky bol uložený do databázy a zaradený do synchronizácie.':'SPP revízna správa bola uložená do databázy a zaradená do synchronizácie.');
 })().catch(sppFail);
});
interface InstallEvent extends Event { prompt(): Promise<void> }
let installPrompt: InstallEvent | undefined, waitingWorker: ServiceWorker | undefined;
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event as InstallEvent; });
async function setupPwa(): Promise<void> {
  if (location.protocol === 'file:' || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    function notify(worker: ServiceWorker | null) { if (!worker) return; waitingWorker = worker; const el = document.querySelector<HTMLElement>('#update-notice')!; el.hidden = false; el.innerHTML = `Nová verzia je pripravená. ${button('Načítať po uložení', 'apply-update', '', 'btn secondary')}`; }
    notify(registration.waiting);
    registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', () => { if (registration.waiting && navigator.serviceWorker.controller) notify(registration.waiting); }));
    let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (waitingWorker && !reloaded) { reloaded = true; location.reload(); } });
  } catch { message('Offline inštalácia nie je dostupná; miestne údaje zostávajú zachované.', true); }
}
async function init(): Promise<void> {
  if(oneDriveClientId())void resumeOneDrive().then(()=>{if(ready&&!document.querySelector('input:focus,select:focus,textarea:focus'))render();}).catch(()=>{});

  try { data = await load('real'); ready = true; const route = location.hash.slice(1); if (routes.some(r => r[0] === route) || route === 'settings') state.route = route; render(); void initCloud().then(async()=>{try{const connected=await finishGoogleConnect();await loadGoogleState();if(connected){message('Google účet pripojený. Vyberte hlavný kalendár.');await googleAction('calendars');}}catch(e){fail(e);}if(!document.querySelector('input:focus,select:focus,textarea:focus'))render();void syncTick();void googleTick(true);}).catch(()=>{});void queuedFiles().then(q=>{fileQueue=q;});setInterval(()=>void syncTick(),15000);setInterval(()=>void fileTick(),15000);setInterval(()=>void googleTick(true),60000); await setupPwa(); }
  catch (err) { root.innerHTML = `<main class="fatal"><h1>Údaje sa nepodarilo otvoriť</h1><p>${e(err instanceof Error ? err.message : err)}</p><p>Nič sa neprepísalo. Nevymazávajte údaje prehliadača. Skúste aplikáciu otvoriť cez lokálny server alebo podporovaný prehliadač.</p></main>`; }
}
void init();

function showCost():void {
 const job=data.jobs.find(j=>j.id===costJobId);if(!job)return;
 dialog.innerHTML=`<form id="cost-form"><div class="modal-head"><h2>Kalkulácia servisu · ${e(job.number)}</h2>${button('Zavrieť','close-editor','','btn ghost')}</div><div class="modal-body"><div id="form-error" class="form-error" hidden></div><p>Ceny za jednotku sú bez DPH. Skontrolujte sadzby a chýbajúce ceny. Uložením sa výsledná suma zapíše do zákazky.</p><label class="field">Vyhľadať materiál v sklade<input id="cost-search" type="search" placeholder="Kód alebo názov materiálu"></label><div id="cost-results" class="cost-results"></div><div class="toolbar">${button('Pridať prácu','cost-labor','','btn secondary')}${button('Pridať dopravu','cost-transport','','btn secondary')}</div>${costRows(costLines)}<div id="cost-summary">${costSummary(costLines)}</div></div><div class="modal-footer">${button('Zrušiť','close-editor','','btn secondary')}<button type="submit" class="btn primary">Uložiť kalkuláciu a cenu</button></div></form>`;
 if(!dialog.open)dialog.showModal();
}
document.addEventListener('input',event=>{
 const input=event.target as HTMLInputElement;
 if(input.id==='cost-search') {const q=input.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();const rows=q?(data.stocks||[]).filter(s=>q.split(/\s+/).every(w=>(s.code+' '+s.name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(w))).slice(0,15):[];const results=document.querySelector('#cost-results');if(results)results.innerHTML=rows.map(s=>button(s.code+' · '+s.name+' · '+money(s.sale),'cost-add','','btn secondary',`data-id="${e(s.id)}"`)).join('')||(q?'Žiadne položky. Načítajte sklad cez Zásoby.':'');return;}
 const form=input.closest<HTMLFormElement>('#cost-form');if(form){try{const lines=readCostRows(form,costLines);document.querySelector('#cost-summary')!.innerHTML=costSummary(lines);}catch{/* invalid in-progress input */}}
});
document.addEventListener('submit',event=>{
 const form=event.target as HTMLFormElement;if(form.id!=='cost-form')return;event.preventDefault();
 void (async()=>{const lines=readCostRows(form,costLines);if(!lines.length)throw Error('Pridajte aspoň jednu položku.');if(lines.some(l=>!l.name.trim()))throw Error('Vyplňte názov každej položky.');const next=structuredClone(data),job=next.jobs.find(j=>j.id===costJobId);if(!job)throw Error('Zákazka sa nenašla.');job.costing=lines;job.amount=totals(lines).gross;job.updatedAt=new Date().toISOString();job.version++;await commit(next,costRevision);dirty=false;closeEditor();message('Kalkulácia aj konečná cena sú uložené.');})().catch(fail);
});

function showSyncStatus():void{document.querySelectorAll('#sync-status,.save-state,.storage-banner > span').forEach(el=>el.textContent=cloudState.status);}
async function syncTick(choice?:'local'|'remote'):Promise<void>{
 if(!ready||state.workspace!=='real'||busy||syncBusy||googleBusy||oneDriveBusy||fileBusy||dialog.open||dirty||!cloudState.enabled)return;
 // Avoid replacing partially entered settings / upload fields during polling.
 const run=async()=>{syncBusy=true;try{const result=await synchronize(choice);if(result){data=result;if(!document.querySelector('input:focus,select:focus,textarea:focus'))render();}showSyncStatus();if(cloudState.conflicts.length&&state.route==='settings'&&!document.querySelector('input:focus'))render();}catch(err){cloudState.status=err instanceof Error?errorText(err):'Synchronizácia sa zopakuje';showSyncStatus();}finally{syncBusy=false;}};
 if(navigator.locks)await navigator.locks.request('spektra-sync',{ifAvailable:true},async lock=>{if(lock)await run();});else await run();
 void fileTick();
 if(googlePending&&!cloudState.conflicts.length){googlePending=false;void googleTick(true,true);}
}
async function cloudAction(action:string,id:string):Promise<void>{
 if(state.workspace!=='real'||busy||dirty||dialog.open||oneDriveBusy||fileBusy)throw Error('Najskôr dokončite otvorený formulár alebo prenos.');
 if(action==='sync-enable'){
  if(!confirm('Prepojiť miestne údaje s účtom '+cloudState.email+'? Existujúce údaje oboch zariadení sa zlúčia. Pred prepojením sa uloží ochranná miestna kópia.'))return;
  data=await enableCloud();render();await syncTick();return;
 }
 if(action==='sync-logout'){await logoutCloud();resetGoogleSync();render();return;}
 if(action==='sync-now'){await syncTick();render();return;}
 if(action==='sync-local'||action==='sync-remote'){
  if(!confirm('Pri konfliktných poliach použiť '+(action==='sync-local'?'hodnoty tohto zariadenia':'hodnoty z cloudu')+'? Ostatné zmeny sa zlúčia.'))return;
  await syncTick(action==='sync-local'?'local':'remote');render();return;
 }
 if(action==='sync-recovery'){const old=await loadRecovery();if(!old)throw Error('Ochranná kópia zatiaľ neexistuje.');download('Spektra-pred-synchronizaciou.json',JSON.stringify(old));return;}
 if(action==='files-manuals'){await enqueueManuals(true);return;}
 if(action==='files-retry'){await fileTick();render();return;}
 if(action==='files-cancel'){const f=fileQueue.find(f=>f.id===id&&f.owner===cloudUser());if(f&&confirm('Zrušiť čakajúci prenos '+f.name+'?')){await queueFile(id);fileQueue=await queuedFiles();render();}return;}
 if(action==='files-download'){
  const f=data.attachments?.find(f=>f.id===id);if(!f)return;
  fileBusy=true;try{const blob=await attachmentBlob(f.itemId,f.driveAccount),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}finally{fileBusy=false;}return;
 }
}
async function enqueue(files:{file:Blob;name:string;manualId?:string}[],jobId:string):Promise<void>{
 if(state.workspace!=='real'||!cloudUser()||!cloudState.enabled)throw Error('Najskôr zapnite synchronizáciu v Nastaveniach.');
 const driveAccount=oneDriveAccountId();if(!driveAccount||!oneDriveState().connected)throw Error('Najskôr pripojte OneDrive v Nastaveniach.');
 const owner=cloudUser();
 for(const input of files){
  const id=input.manualId?'manual-'+input.manualId:crypto.randomUUID();
  if(data.attachments?.some(f=>f.id===id)||(await queuedFiles()).some(f=>f.id===id))continue;
  const mime=await fileType(input.file,input.name);
  await queueFile({id,owner,driveAccount,name:input.name.slice(0,240),mime,jobId,manualId:input.manualId||'',file:input.file,createdAt:new Date().toISOString()});
 }
 fileQueue=await queuedFiles();fileStatus='Súbory sú uložené v zariadení a čakajú na prenos.';render();void fileTick();
}
async function enqueueManuals(explicit=false):Promise<void>{
 if(!cloudState.enabled||!oneDriveState().connected){if(explicit)throw Error('Pripojte synchronizáciu aj OneDrive.');return;}
 const manuals=await listManuals();await enqueue(manuals.map(m=>({file:m.file,name:m.filename,manualId:m.id})), '');
}
async function fileTick():Promise<void>{
 if(state.workspace!=='real'||fileBusy||busy||syncBusy||oneDriveBusy||dialog.open||!navigator.onLine||!oneDriveState().connected||!cloudState.enabled||!cloudUser())return;
 const run=async()=>{fileBusy=true;try{
  fileQueue=await queuedFiles();const f=fileQueue.find(x=>x.owner===cloudUser());if(!f)return;
  const meta=await loadSyncMeta();if(meta?.owner!==f.owner)throw Error('Účet synchronizácie nezodpovedá prílohe.');
  if(f.driveAccount!==oneDriveAccountId())throw Error('Čakajúci súbor patrí inému OneDrive účtu. Pripojte pôvodný účet.');
  const itemId=await uploadAttachment(f.file,f.id,f.mime,f.driveAccount);
  if(dialog.open||dirty)return; // Keep the durable queue; retry the same filename after editing finishes.
  const current=await load('real');if(f.jobId&&!current.jobs.some(j=>j.id===f.jobId))throw Error('Zákazka prílohy chýba. Prenos zostal v zozname.');
  if(!current.attachments?.some(a=>a.id===f.id)){current.attachments=[...(current.attachments||[]),{id:f.id,name:f.name,mime:f.mime,bytes:f.file.size,jobId:f.jobId,manualId:f.manualId,itemId,driveAccount:f.driveAccount,createdAt:f.createdAt,updatedAt:new Date().toISOString()}];data=await save('real',current,current.revision);}
  await queueFile(f.id);fileQueue=await queuedFiles();fileStatus='Uložené v OneDrive: '+f.name;
 }catch(err){fileStatus=err instanceof Error?errorText(err):'Prenos sa zopakuje';}finally{fileBusy=false;if(state.route==='files'&&!document.querySelector('input:focus,select:focus'))render();}};
 if(navigator.locks)await navigator.locks.request('spektra-file-uploads',{ifAvailable:true},async lock=>{if(lock)await run();});else await run();
}
document.addEventListener('submit',event=>{
 const form=event.target as HTMLFormElement;
 if(form.id==='sync-login-form'){event.preventDefault();if(syncBusy||fileBusy||busy){message('Počkajte na dokončenie prenosu.',true);return;}const fields=new FormData(form),email=String(fields.get('email')||''),password=String(fields.get('password')||'');form.reset();void loginCloud(email,password).then(async()=>{render();void syncTick();await loadGoogleState();render();void googleTick(true);}).catch(fail);}
 if(form.id==='attachment-form'){event.preventDefault();const fields=new FormData(form),files=fields.getAll('files').filter((x):x is File=>x instanceof File&&!!x.name);void enqueue(files.map(f=>({file:f,name:f.name})),String(fields.get('jobId')||'')).catch(fail);}
});
window.addEventListener('online',()=>{void syncTick();void resumeOneDrive().then(()=>fileTick()).catch(()=>{});});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void syncTick();});

installCalendarSwipe(document,direction=>{
 const action=direction==='next'?'calendar-next':'calendar-prev',button=document.querySelector<HTMLElement>('[data-action="'+action+'"]');
 if((state.route==='calendar'||state.route==='home')&&button&&!dialog.open)void act(action,button).catch(fail);
});

const stockView:StockView={result:null,loading:false,error:'',page:0};
let stockKey='',stockRequest=0,stockTimer:ReturnType<typeof setTimeout>|undefined;
function scheduleStocks():void{
 const key=state.route==='commerce'&&state.workspace==='real'?cloudUser()+'|'+state.query+'|'+(stockView.category||''):'';
 if(key===stockKey)return;
 const previousUser=stockKey.split('|')[0];stockKey=key;stockRequest++;clearTimeout(stockTimer);stockView.loading=false;stockView.page=0;stockView.result=null;stockView.error='';
 if(!key||previousUser!==cloudUser()){stockView.categories=[];stockView.category='';stockView.categoryError='';}
 if(key&&cloudUser())stockTimer=setTimeout(()=>void refreshStocks(),previousUser===cloudUser()?250:0);
}
async function refreshStocks():Promise<void>{
 if(state.route!=='commerce'||state.workspace!=='real'||!cloudUser())return;
 clearTimeout(stockTimer);const request=++stockRequest,owner=cloudUser(),query=state.query,page=stockView.page,category=stockView.category||'';
 stockView.loading=true;stockView.error='';renderStockContent();
 try{const [stocks,categories]=await Promise.allSettled([readPohodaStocks(query,page,category),readPohodaCategories()]);if(request!==stockRequest||owner!==cloudUser()||state.route!=='commerce')return;
  if(categories.status==='fulfilled'){stockView.categories=categories.value;stockView.categoryError='';}else stockView.categoryError='Členenie sa nepodarilo načítať. Skúste Obnoviť.';
  if(stocks.status==='rejected')throw stocks.reason;stockView.result=stocks.value;}
 catch(err){if(request===stockRequest)stockView.error=err instanceof Error?err.message:'Načítanie zlyhalo.';}
 finally{if(request===stockRequest){stockView.loading=false;renderStockContent();}}
}
function renderStockContent():void{
 if(state.route!=='commerce')return;
 const host=document.querySelector('#main-content'),input=document.querySelector<HTMLInputElement>('#page-search'),focused=document.activeElement===input,pos=input?.selectionStart;
 if(host)host.innerHTML=stocksPage(stockView,state.query,!!cloudUser(),state.workspace==='demo');
 if(focused){const replacement=document.querySelector<HTMLInputElement>('#page-search');replacement?.focus();if(pos!=null)try{replacement?.setSelectionRange(pos,pos);}catch{}}
}
setInterval(()=>{if(document.visibilityState==='visible'&&!stockView.loading&&!document.querySelector('#page-search:focus, [data-stock-category]:focus'))void refreshStocks();},60000);
window.addEventListener('online',()=>void refreshStocks());

let googleTimer:ReturnType<typeof setTimeout>|undefined;
function scheduleGoogle():void{
 if(!ready||state.workspace!=='real'||!['calendar','home'].includes(state.route)||!googleSyncState().enabled)return;
 clearTimeout(googleTimer);googleTimer=setTimeout(()=>void googleTick(),200);
}
async function googleTick(force=false,push=false):Promise<void>{
 if(!ready||state.workspace!=='real'||!cloudUser()||googleBusy||busy||syncBusy||dialog.open||dirty||!navigator.onLine)return;
 const g=googleSyncState();if(!g.connected||!g.calendarId)return;googleBusy=true;
 try{
  if(push&&cloudState.enabled)await googleAction('sync');
  const date=state.calendarMode==='month'&&state.route!=='home'?state.month+'-01':state.date;
  const from=addDays(date,-8)+'T00:00:00Z',to=addDays(date,45)+'T00:00:00Z';
  const old=JSON.stringify(g);await loadGoogleEvents(from,to,force);
  if(old!==JSON.stringify(googleSyncState())&&!document.querySelector('input:focus,select:focus,textarea:focus'))render();
 }catch(error){googleSyncState().error=error instanceof Error?errorText(error):'Google synchronizácia sa zopakuje.';if(!document.querySelector('input:focus,select:focus,textarea:focus'))render();}finally{googleBusy=false;}
}
async function googleServerAction(action:string,id:string):Promise<void>{
 if(state.workspace!=='real')throw Error('Google je dostupný iba vo vlastnom pracovnom priestore.');
 if(googleBusy||busy)throw Error('Počkajte na dokončenie Google prenosu.');
 if(dirty)throw Error('Najskôr uložte rozpracované zmeny.');
 if(action==='google-server-refresh'){await loadGoogleState();await googleTick(true,true);render();return;}
 googleBusy=true;
 try{
  if(action==='google-server-config'){
   const input=document.querySelector<HTMLInputElement>('#google-server-client-secret');
   const clientSecret=input?.value||'';if(input)input.value='';
   await googleAction('configure',{clientId:document.querySelector<HTMLInputElement>('#google-server-client-id')?.value.trim()||'',clientSecret,mailEnabled:document.querySelector<HTMLInputElement>('#google-server-mail')?.checked||false});message('Poverenia sú uložené na serveri. Teraz pripojte Google účet.');
  }else if(action==='google-server-connect'){await beginGoogleConnect();}
  else if(action==='google-server-calendars'){await googleAction('calendars');}
  else if(action==='google-server-disconnect'){
   if(!confirm('Odpojiť Google a zastaviť automatické prenosy a správy? Udalosti aj zákazky zostanú zachované.'))return;
   await googleAction('disconnect');message('Google bol odpojený.');
  }else if(action==='google-server-job'){
   if(!cloudState.enabled)throw Error('Najskôr zapnite synchronizáciu pracovného priestoru.');
   const saved=await synchronize();if(saved)data=saved;if(cloudState.conflicts.length)throw Error('Najskôr vyriešte konflikt synchronizácie v Nastaveniach.');
   await googleAction('sync',{jobId:id});const refreshed=await synchronize();if(refreshed)data=refreshed;if(editor?.type==='job'&&editor.id===id&&!dirty)openEditor('job',id);const link=googleLink(id);if(link?.last_error)throw Error(link.last_error);if(googleSyncState().error)throw Error(googleSyncState().error);message('Google udalosť je prepojená.');
  }else if(action==='google-server-link'){
   const jobId=document.querySelector<HTMLSelectElement>('#google-link-job')?.value;if(!jobId)throw Error('Vyberte zákazku.');
   const saved=await synchronize();if(saved)data=saved;if(cloudState.conflicts.length)throw Error('Najskôr vyriešte konflikt synchronizácie v Nastaveniach.');
   await googleAction('link',{jobId,eventId:id});const refreshed=await synchronize();if(refreshed)data=refreshed;document.querySelector<HTMLDialogElement>('#google-event-dialog')?.close();message('Udalosť je pripojená k zákazke.');
  }
 }finally{googleBusy=false;render();}
}
function showGoogleEvent(id:string):void{
 const g=googleSyncState(),ev=g.events.find(x=>x.id===id);if(!ev)return;
 let popup=document.querySelector<HTMLDialogElement>('#google-event-dialog');if(!popup){popup=document.createElement('dialog');popup.id='google-event-dialog';popup.className='google-event-detail';document.body.append(popup);}
 const range=eventRange(ev),when=ev.start?.date?dateLabel(ev.start.date):range?dateLabel(range.start,{dateStyle:'full',timeStyle:'short'}):'Bez termínu';
 popup.innerHTML=`<div class="panel-head"><h2>${e(ev.summary)}</h2>${button('Zavrieť','google-event-close','close','icon-btn')}</div><p>${e(when)}</p><p>${e(ev.location||'')}</p><div class="toolbar"><a class="btn secondary" href="${e(googleUrl(ev))}" target="_blank" rel="noopener noreferrer">Otvoriť v Google</a>${button('Vytvoriť zákazku','google-event-new','plus','btn primary',`data-id="${e(id)}"`)}</div><hr><label class="field"><span>Pripojiť k existujúcej zákazke</span><select id="google-link-job"><option value="">Vyberte zákazku</option>${data.jobs.filter(j=>!g.links.some(l=>l.job_id===j.id)&&j.status!=='cancelled').map(j=>`<option value="${e(j.id)}">${e(j.number+' · '+j.title)}</option>`).join('')}</select></label>${button('Pripojiť udalosť','google-server-link','calendar','btn secondary',`data-id="${e(id)}"`)}<p class="tiny muted">Zákazka prevezme dátum a čas z Google. Jej dokumenty a kalkulácia zostanú zachované.</p>`;
 popup.showModal();
}

