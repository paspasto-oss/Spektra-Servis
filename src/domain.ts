import { validateStocks, validateLines, type Stock, type CostLine } from './lib/commerce.js';
export const APP_VERSION = '0.1.0';
export const ZONE = 'Europe/Bratislava';
export const KINDS = { servis: 'Servis', revizia: 'Revízia', obhliadka: 'Obhliadka', montaz: 'Montáž' } as const;
export const STATUSES = { new: 'Nová', planned: 'Naplánovaná', active: 'Rozpracovaná', parts: 'Čaká na diel', done: 'Dokončená', cancelled: 'Zrušená' } as const;
export const DEVICE_TYPES = { gas: 'Plynový kotol', heatpump: 'Tepelné čerpadlo', ac: 'Klimatizácia', ventilation: 'Rekuperácia', stove: 'Plynový sporák', gasline: 'Rozvod plynu', pellet: 'Kotol na biomasu', other: 'Iné' } as const;
export type Kind = keyof typeof KINDS;
export type JobStatus = keyof typeof STATUSES;
export interface Base { id: string; createdAt: string; updatedAt: string }
export interface Customer extends Base { name: string; company: string; ico?: string; dic?: string; icDph?: string; phone: string; email: string; address: string; notes: string; archived: boolean; noReminders?: boolean }
/** Posledná odoslaná servisná výzva; due = termín, ktorého sa týkala. */
export interface ServiceNotice { due: string; sentAt: string; to: string; via: 'gmail' | 'mail' }
export interface Device extends Base { customerId: string; type: keyof typeof DEVICE_TYPES; manufacturer: string; model: string; serial: string; location: string; nextService: string; notes: string; archived: boolean; serviceNotice?: ServiceNotice }
export const INSPECTION_STATES = { draft: 'Rozpracovaná', in_progress: 'Rozpracovaná', completed: 'Dokončená', approved: 'Schválená', converted: 'Dokončená', cancelled: 'Zrušená', archived: 'Archív' } as const;
export const QUOTE_STATES = { lead: 'Rozpracovaná', draft: 'Rozpracovaná', ready: 'Na schválenie', sent: 'Odoslaná', approved: 'Schválená', rejected: 'Odmietnutá' } as const;
/** Stav dokumentov vedených v Cenových ponukách; Servis ho iba zobrazuje, nikdy neupravuje. */
export interface JobInspection { id: string; status: keyof typeof INSPECTION_STATES; photos: number; updatedAt: string }
export interface JobQuote { id: string; number: string; status: keyof typeof QUOTE_STATES; total: number | null; count: number; updatedAt: string }
export interface JobDocuments { inspection?: JobInspection; quote?: JobQuote }
export interface Job extends Base { documents?: JobDocuments;  number: string; customerId: string; deviceId: string; title: string; kind: Kind; status: JobStatus; start: string; duration: number; address: string; issue: string; resolution: string; result: 'pending' | 'ok' | 'fail'; payment: 'unpaid' | 'paid'; amount: number | null; costing?: CostLine[]; googleEvent?: {calendarId:string;eventId:string}; customerNotifications?:boolean; version: number }
export interface Tip extends Base { title: string; category: 'fault' | 'tip' | 'regulation'; manufacturer: string; model: string; code: string; symptoms: string; solution: string; source: string; verification: 'draft' | 'field' | 'manufacturer'; verifiedAt: string; jobId: string }
export interface Attachment extends Base { name:string; mime:string; bytes:number; jobId:string; itemId:string; driveAccount:string; manualId:string }
export interface SppReport extends Base { reportNo:string; customerId:string; customerName:string; address:string; inspectionDate:string; state:'draft'|'ready'|'issued'; payload:string }
export const SPP_PROFILE_FIELDS = ['technician','certificate','employerName','employerAuthorization','group','gas','operatingPressure','mop','dimensions','pressureTestType','medium','pressureMode','pressurePreset','strengthPressure','strengthMinutes','tightPressure','tightMinutes','settlingMinutes','procedure','procedureArticle','instruments','strengthGauge','strengthGaugeMax','strengthGaugeResolution','strengthCalibration','tightGauge','tightGaugeMax','tightGaugeResolution','tightCalibration','signatureMode'] as const;
export interface Settings { technician: string; company: string; baseAddress: string; sppProfile?: { version:1; values:Record<string,string> } }
export interface Data { schemaVersion: 1; revision: number; customers: Customer[]; devices: Device[]; jobs: Job[]; tips: Tip[]; settings: Settings; lastBackup: string; stocks?: Stock[]; catalogImportedAt?: string; attachments?: Attachment[]; sppReports?:SppReport[]; testReports?:SppReport[] }
export function validateDocuments(input: unknown): JobDocuments {
  const bad = (): never => { throw new Error('Neplatné údaje: dokumenty zákazky'); };
  const obj = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : bad();
  const str = (v: unknown, max: number): string => typeof v === 'string' && v.length <= max ? v : bad();
  const num = (v: unknown, max: number): number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : bad();
  const when = (v: unknown): string => { const s = str(v, 40); return Number.isFinite(Date.parse(s)) ? s : bad(); };
  const one = <T extends object>(v: unknown, states: T): keyof T => typeof v === 'string' && Object.hasOwn(states, v) ? v as keyof T : bad();
  const root = obj(input), out: JobDocuments = {};
  if (root.inspection !== undefined) { const i = obj(root.inspection); out.inspection = { id: str(i.id, 200), status: one(i.status, INSPECTION_STATES), photos: num(i.photos, 1000), updatedAt: when(i.updatedAt) }; }
  if (root.quote !== undefined) { const q = obj(root.quote); out.quote = { id: str(q.id, 200), number: str(q.number, 80), status: one(q.status, QUOTE_STATES), total: q.total === null ? null : num(q.total, 100000000), count: num(q.count, 10000), updatedAt: when(q.updatedAt) }; }
  return out;
}
/** Prevezme nahlásené stavy k existujúcim zákazkám. Vráti null, ak sa nič nezmenilo. */
export function applyJobLinks(data: Data, input: unknown): Data | null {
  if (!Array.isArray(input) || input.length > 5000) return null;
  let next: Data | null = null;
  for (const raw of input) {
    const index = data.jobs.findIndex(j => j.id === (raw as { jobId?: unknown } | null)?.jobId); if (index < 0) continue;
    let incoming: JobDocuments; try { incoming = validateDocuments({ inspection: (raw as JobDocuments).inspection, quote: (raw as JobDocuments).quote }); } catch { continue; }
    const old = (next || data).jobs[index]!.documents || {}, merged = newerDocuments(old, incoming);
    // Samotný posun času nie je zmena, inak by každé písmeno v obhliadke spustilo synchronizáciu.
    const visible = (d: JobDocuments): string => JSON.stringify([d.inspection, d.quote].map(x => x && { ...x, updatedAt: '' }));
    if (visible(merged) === visible(old)) continue;
    next ||= structuredClone(data); next.jobs[index]!.documents = merged;
  }
  return next;
}
export function newerDocuments(a: JobDocuments = {}, b: JobDocuments = {}): JobDocuments {
  const pick = <T extends { updatedAt: string }>(x?: T, y?: T): T | undefined => !x ? y : !y ? x : y.updatedAt > x.updatedAt || (y.updatedAt === x.updatedAt && JSON.stringify(y) > JSON.stringify(x)) ? y : x;
  const inspection = pick(a.inspection, b.inspection), quote = pick(a.quote, b.quote);
  return { ...(inspection ? { inspection } : {}), ...(quote ? { quote } : {}) };
}
export const stamp = (): Base => { const now = new Date().toISOString(); return { id: crypto.randomUUID(), createdAt: now, updatedAt: now }; };
export function emptyData(): Data { return { schemaVersion: 1, revision: 0, customers: [], devices: [], jobs: [], tips: [], settings: { technician: 'Pavol Pastorek', company: 'Spektra Install s.r.o.', baseAddress: 'Hollého 210, Rajec' }, lastBackup: '' }; }
export const customerPhoneKey=(value:string):string=>{const digits=value.replace(/\D/g,'');return digits.length>=9?digits.slice(-9):digits;};
export function sameCustomer(a:Pick<Customer,'name'|'company'|'phone'|'email'|'address'>,b:Pick<Customer,'name'|'company'|'phone'|'email'|'address'>):boolean{
  const nameA=normalize(a.name||a.company),nameB=normalize(b.name||b.company);if(!nameA||nameA!==nameB)return false;
  const phoneA=customerPhoneKey(a.phone),phoneB=customerPhoneKey(b.phone),emailA=a.email.trim().toLowerCase(),emailB=b.email.trim().toLowerCase();
  if(phoneA.length>=7&&phoneA===phoneB)return true;
  if(emailA.includes('@')&&emailA===emailB)return true;
  return !phoneA&&!phoneB&&!emailA&&!emailB&&!!normalize(a.address)&&normalize(a.address)===normalize(b.address);
}
export const normalize = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('sk').trim();
export const matches = (text: string, q: string): boolean => normalize(q).split(/\s+/).every(part => normalize(text).includes(part));
export const isOpen = (j: Job): boolean => j.status !== 'done' && j.status !== 'cancelled';
export const deviceName = (d?: Device): string => d ? [d.manufacturer, d.model].filter(Boolean).join(' ') || DEVICE_TYPES[d.type] : 'Bez priradeného zariadenia';
export function nextNumber(data: Data, year: string): string { const re = new RegExp(`^S-${year}-(\\d+)$`); return `S-${year}-${String(Math.max(0, ...data.jobs.map(j => Number(j.number.match(re)?.[1] || 0))) + 1).padStart(4, '0')}`; }
export function safeUrl(raw: string): string { try { const url = new URL(raw); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } }

/** Import validation rejects unknown properties, invalid enums, broken references and unsafe URLs. */
export function validateData(input: unknown): Data {
  const fail = (what: string): never => { throw new Error('Neplatné údaje: ' + what); };
  function obj(v: unknown, label: string): Record<string, unknown> { if (!v || typeof v !== 'object' || Array.isArray(v)) return fail(label); return v as Record<string, unknown>; }
  function str(v: unknown, label: string, max = 12000): string { if (typeof v !== 'string' || v.length > max) return fail(label); return v; }
  function num(v: unknown, label: string, min: number, max: number): number { if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) return fail(label); return v; }
  function choice<T extends string>(v: unknown, options: readonly T[], label: string): T { if (typeof v !== 'string' || !options.includes(v as T)) return fail(label); return v as T; }
  function bool(v: unknown, label: string): boolean { if (typeof v !== 'boolean') return fail(label); return v; }
  function date(v: unknown, label: string): string { const s = str(v, label, 10); if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s + 'T12:00:00Z')) || new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) !== s)) return fail(label); return s; }
  function base(o: Record<string, unknown>): Base { const id = str(o.id, 'identifikátor', 80); if (!/^[a-zA-Z0-9_-]+$/.test(id)) return fail('identifikátor'); const createdAt = str(o.createdAt, 'čas vytvorenia', 40), updatedAt = str(o.updatedAt, 'čas zmeny', 40); if (!Number.isFinite(Date.parse(createdAt)) || !Number.isFinite(Date.parse(updatedAt))) return fail('čas záznamu'); return { id, createdAt, updatedAt }; }
  function arr<T>(v: unknown, label: string, parse: (o: Record<string, unknown>) => T): T[] { if (!Array.isArray(v) || v.length > 20000) return fail(label); return v.map(x => parse(obj(x, label))); }
  function notice(v: unknown): ServiceNotice { const n = obj(v, 'servisná výzva'), sentAt = str(n.sentAt, 'čas výzvy', 40); if (!Number.isFinite(Date.parse(sentAt))) return fail('čas výzvy'); return { due: date(n.due, 'termín výzvy'), sentAt, to: str(n.to, 'príjemca výzvy', 200), via: choice(n.via, ['gmail', 'mail'], 'spôsob výzvy') }; }
  const root = obj(input, 'formát zálohy');
  if (root.schemaVersion !== 1) return fail('nepodporovaná verzia zálohy');
  const settings = obj(root.settings, 'nastavenia');
  const data: Data = {
    schemaVersion: 1, revision: num(root.revision, 'verzia dát', 0, Number.MAX_SAFE_INTEGER),
    settings: { technician: str(settings.technician, 'technik', 160), company: str(settings.company, 'firma', 200), baseAddress: str(settings.baseAddress, 'adresa', 400) },
    lastBackup: str(root.lastBackup, 'čas zálohy', 40), ...(root.stocks===undefined ? {} : {stocks:validateStocks(root.stocks)}), ...(root.catalogImportedAt===undefined ? {} : {catalogImportedAt:str(root.catalogImportedAt,'čas importu',40)}),
    customers: arr(root.customers, 'zákazníci', o => ({ ...base(o), name: str(o.name, 'meno', 160), company: str(o.company, 'firma', 200), ico: str(o.ico ?? '', 'IČO', 20), dic: str(o.dic ?? '', 'DIČ', 30), icDph: str(o.icDph ?? '', 'IČ DPH', 30), phone: str(o.phone, 'telefón', 60), email: str(o.email, 'e-mail', 200), address: str(o.address, 'adresa', 400), notes: str(o.notes, 'poznámka'), archived: bool(o.archived, 'archív zákazníka'), ...(o.noReminders===undefined?{}:{noReminders:bool(o.noReminders,'súhlas s pripomienkami')}) })),
    devices: arr(root.devices, 'zariadenia', o => ({ ...base(o), customerId: str(o.customerId, 'zákazník', 80), type: choice(o.type, Object.keys(DEVICE_TYPES), 'typ zariadenia') as Device['type'], manufacturer: str(o.manufacturer, 'výrobca', 120), model: str(o.model, 'model', 160), serial: str(o.serial, 'výrobné číslo', 160), location: str(o.location, 'umiestnenie', 400), nextService: date(o.nextService, 'ďalší servis'), notes: str(o.notes, 'poznámka'), archived: bool(o.archived, 'archív zariadenia'), ...(o.serviceNotice===undefined?{}:{serviceNotice:notice(o.serviceNotice)}) })),
    jobs: arr(root.jobs, 'zákazky', o => ({ ...base(o), ...(o.googleEvent===undefined?{}:{googleEvent:{calendarId:str(obj(o.googleEvent,'Google väzba').calendarId,'Google kalendár',1024),eventId:str(obj(o.googleEvent,'Google väzba').eventId,'Google udalosť',1024)}}), ...(o.customerNotifications===undefined?{}:{customerNotifications:bool(o.customerNotifications,'upozornenia zákazníkovi')}), ...(o.documents===undefined?{}:{documents:validateDocuments(o.documents)}), ...(o.costing===undefined?{}:{costing:validateLines(o.costing)}), number: str(o.number, 'číslo zákazky', 40), customerId: str(o.customerId, 'zákazník', 80), deviceId: str(o.deviceId, 'zariadenie', 80), title: str(o.title, 'názov', 200), kind: choice(o.kind, Object.keys(KINDS), 'druh práce') as Kind, status: choice(o.status, Object.keys(STATUSES), 'stav zákazky') as JobStatus, start: str(o.start, 'začiatok', 40), duration: num(o.duration, 'dĺžka', 5, 1440), address: str(o.address, 'adresa', 400), issue: str(o.issue, 'problém'), resolution: str(o.resolution, 'riešenie'), result: choice(o.result, ['pending', 'ok', 'fail'], 'technický výsledok'), payment: choice(o.payment, ['unpaid', 'paid'], 'úhrada'), amount: o.amount === null ? null : num(o.amount, 'suma', 0, 1000000), version: num(o.version, 'verzia udalosti', 0, Number.MAX_SAFE_INTEGER) })),
    tips: arr(root.tips, 'poradňa', o => ({ ...base(o), title: str(o.title, 'názov', 200), category: choice(o.category, ['fault', 'tip', 'regulation'], 'kategória rady'), manufacturer: str(o.manufacturer, 'výrobca', 120), model: str(o.model, 'model', 160), code: str(o.code, 'kód', 80), symptoms: str(o.symptoms, 'prejav'), solution: str(o.solution, 'riešenie'), source: str(o.source, 'zdroj', 2000), verification: choice(o.verification, ['draft', 'field', 'manufacturer'], 'overenie'), verifiedAt: date(o.verifiedAt, 'dátum overenia'), jobId: str(o.jobId, 'odkaz na zákazku', 80) }))
  };
  if(settings.sppProfile!==undefined){
    const profile=obj(settings.sppProfile,'profil SPP'),values=obj(profile.values,'hodnoty profilu SPP');
    if(profile.version!==1||Object.keys(values).some(k=>!SPP_PROFILE_FIELDS.includes(k as typeof SPP_PROFILE_FIELDS[number])))return fail('profil SPP');
    data.settings.sppProfile={version:1,values:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,str(value,'profil SPP: '+key,2500)]))};
  }
  if (!Number.isInteger(data.revision)) return fail('verzia dát');
  if(root.attachments!==undefined) data.attachments=arr(root.attachments,'prílohy',o=>({...base(o), name:str(o.name,'názov súboru',240),mime:choice(o.mime,['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif'],'typ súboru'),bytes:num(o.bytes,'veľkosť súboru',1,100*1024*1024),jobId:str(o.jobId,'zákazka',80),itemId:str(o.itemId,'OneDrive súbor',200),driveAccount:str(o.driveAccount,'OneDrive účet',200),manualId:str(o.manualId,'návod',80)}));
  if(root.sppReports!==undefined) data.sppReports=arr(root.sppReports,'revízne správy SPP',o=>({...base(o),reportNo:str(o.reportNo,'číslo správy SPP',60),customerId:str(o.customerId,'zákazník SPP',80),customerName:str(o.customerName,'meno zákazníka SPP',200),address:str(o.address,'adresa SPP',500),inspectionDate:date(o.inspectionDate,'dátum revízie SPP'),state:choice(o.state,['draft','ready','issued'],'stav správy SPP'),payload:str(o.payload,'obsah správy SPP',120000)}));
  if(root.testReports!==undefined) data.testReports=arr(root.testReports,'protokoly skúšok',o=>({...base(o),reportNo:str(o.reportNo,'číslo protokolu skúšok',60),customerId:str(o.customerId,'zákazník skúšky',80),customerName:str(o.customerName,'meno zákazníka skúšky',200),address:str(o.address,'adresa skúšky',500),inspectionDate:date(o.inspectionDate,'dátum skúšky'),state:choice(o.state,['draft','ready','issued'],'stav protokolu skúšok'),payload:str(o.payload,'obsah protokolu skúšok',200000)}));
  for(const a of data.attachments||[]) if(a.jobId&&!data.jobs.some(j=>j.id===a.jobId))return fail('príloha bez zákazky');
  const all = [...(data.attachments||[]), ...(data.sppReports||[]), ...(data.testReports||[]), ...data.customers, ...data.devices, ...data.jobs, ...data.tips];
  if (new Set(all.map(x => x.id)).size !== all.length) return fail('opakované identifikátory');
  const customers = new Set(data.customers.map(x => x.id));
  const devices = new Map(data.devices.map(x => [x.id, x]));
  const jobs = new Set(data.jobs.map(x => x.id));
  if (new Set(data.jobs.map(x => x.number)).size !== data.jobs.length) return fail('opakované čísla zákaziek');
  for (const c of data.customers) if (!c.name.trim() && !c.company.trim()) return fail('chýbajúce meno zákazníka');
  for (const d of data.devices) { if (!customers.has(d.customerId)) return fail('zariadenie bez zákazníka'); if (!d.model.trim()) return fail('chýbajúci model'); }
  for (const j of data.jobs) {
    if (!j.title.trim() || !customers.has(j.customerId) || (j.deviceId && devices.get(j.deviceId)?.customerId !== j.customerId)) return fail('väzby zákazky');
    if (j.start && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(j.start) || !Number.isFinite(Date.parse(j.start)) || new Date(j.start).toISOString() !== j.start)) return fail('čas zákazky');
    if (['planned', 'active'].includes(j.status) && !j.start) return fail('naplánovaná zákazka nemá termín');
    if (!Number.isInteger(j.version) || !Number.isInteger(j.duration)) return fail('verzia alebo dĺžka');
  }
  for (const tip of data.tips) {
    if (!tip.title.trim() || (tip.jobId && !jobs.has(tip.jobId))) return fail('rada bez názvu alebo zákazky');
    if (tip.source && !safeUrl(tip.source)) return fail('zdroj musí byť platný HTTPS odkaz');
    if (tip.verification !== 'draft' && (!tip.verifiedAt || (tip.category === 'fault' && !tip.model.trim()))) return fail('overenie rady vyžaduje dátum a pri poruche model');
    if (tip.verification === 'manufacturer' && !tip.source) return fail('podklad výrobcu vyžaduje odkaz na zdroj');
  }
  for(const report of data.sppReports||[]){if((report.state!=='draft'&&!report.customerName.trim())||!report.reportNo.trim())return fail('SPP správa bez zákazníka alebo čísla');if(report.customerId&&!customers.has(report.customerId))return fail('SPP správa bez zákazníka');try{const parsed=JSON.parse(report.payload);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return fail('obsah správy SPP');}catch{return fail('obsah správy SPP');}}
  for(const report of data.testReports||[]){if((report.state!=='draft'&&!report.customerName.trim())||!report.reportNo.trim())return fail('protokol skúšok bez zákazníka alebo čísla');if(report.customerId&&!customers.has(report.customerId))return fail('protokol skúšok bez zákazníka');try{const parsed=JSON.parse(report.payload);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return fail('obsah protokolu skúšok');}catch{return fail('obsah protokolu skúšok');}}
  return data;
}

