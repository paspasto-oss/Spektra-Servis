import {button,e,icon} from '../ui.js';
import {themeChoice,THEME_LABELS,type ThemeChoice} from '../lib/theme.js';
export const MAIN_AGENDAS=[['jobs','Zákazky','Priebeh práce a dokumenty','jobs'],['calendar','Kalendár','Termíny a výjazdy','calendar'],['quotes','Cenové ponuky','Ponuky a kalkulácie','euro'],['revisions','Revízie','RS2, SPP a tlakové skúšky','shield'],['customers','Adresár','Zákazníci a zariadenia','customers']] as const;
/** Routes that belong to a main agenda, so the agenda stays highlighted inside its sub-pages. */
const AGENDA_OF:Record<string,string>={home:'calendar',rs2:'revisions',spp:'revisions',tests:'revisions'};
/** Short labels for the mobile bottom tab bar, where five full names do not fit. */
const SHORT_LABELS:Record<string,string>={jobs:'Zákazky',calendar:'Kalendár',quotes:'Ponuky',revisions:'Revízie',customers:'Adresár'};
export function mainNavigation(route:string):string {
 return `<nav class="agenda-nav" aria-label="Hlavné agendy">${MAIN_AGENDAS.map(([id,label,hint,symbol])=>`<button type="button" data-action="route-${id}" title="${e(hint)}" class="agenda-button ${(AGENDA_OF[route]||route)===id?'selected':''}" ${(AGENDA_OF[route]||route)===id?'aria-current="page"':''}>${icon(symbol)}<span><strong>${label}</strong><em class="nav-short" aria-hidden="true">${SHORT_LABELS[id]||label}</em><small>${hint}</small></span></button>`).join('')}</nav>`;
}
export function moreNavigation():string {
 return `<details class="more-navigation"><summary aria-label="Ďalšie možnosti">${icon('menu')}<span class="more-label">Viac</span></summary><nav aria-label="Ďalšie možnosti">${button('Monitoring kotlov','route-monitoring','boiler')}${button('Príjmový doklad','route-doklad','file')}${button('Zásoby','route-commerce','archive')}${button('Knižnica znalostí','route-knowledge','knowledge')}${button('Súbory / OneDrive','route-files','upload')}${button('Synchronizácia a zálohy','route-settings','settings')}${button('Inštalovať aplikáciu','install','download')}${themeSwitch()}</nav></details>`;
}
/** Prepínač vzhľadu; platí pre Spektru aj vložené agendy. */
export function themeSwitch(current:ThemeChoice=themeChoice()):string {
 return `<div class="theme-switch" role="group" aria-label="Vzhľad aplikácie"><span>Vzhľad</span>${(['light','dark','auto'] as const).map(v=>`<button type="button" data-action="set-theme" data-theme-choice="${v}" aria-pressed="${v===current}" class="${v===current?'active':''}">${e(THEME_LABELS[v])}</button>`).join('')}</div>`;
}
export function revisionPage():string {
 const choice=(route:string,symbol:string,title:string,text:string)=>`<button type="button" class="agenda-choice" data-action="route-${route}"><span class="choice-icon">${icon(symbol)}</span><span><strong>${title}</strong><small>${text}</small></span>${icon('right','choice-arrow')}</button>`;
 return `<div class="page-heading"><div><div class="eyebrow">REVÍZIE</div><h1>Revízie</h1><p>Vyberte druh správy. Údaje zákazníka sa preberajú z adresára.</p></div></div><div class="agenda-choices">${choice('rs2','shield','RS2 – revízne správy','Kotly, komíny a vyhradené technické zariadenia')}${choice('spp','file','SPP – plyn a tlakové skúšky','Plynové zariadenia, meranie a tlakové skúšky')}${choice('tests','file','Tlakové skúšky','Vodovod, kúrenie, podlahovka, preplach, vodotesnosť žumpy')}</div>`;
}
export function agendaOptions(route:string,filter:string):string {
 if(route==='jobs')return jobFilterChips(filter);
 if(['revisions','rs2','spp','tests'].includes(route))return `<nav class="agenda-options" aria-label="Revízne agendy">${([['revisions','Revízie','shield'],['rs2','RS2',''],['spp','SPP',''],['tests','Skúšky','']] as const).map(([id,label,symbol])=>button(label,'route-'+id,symbol,'btn '+(route===id?'primary':'secondary'),route===id?'aria-current="page"':'')).join('')}</nav>`;
 return '';
}


/** Status chips for the job list; counts are optional so navigation stays data-free. */
export function jobFilterChips(filter:string,counts:Partial<Record<'open'|'done'|'all',number>>={}):string {
 const chips=[['open','Otvorené',counts.open],['done','Dokončené',counts.done],['','Všetky',counts.all]] as const;
 return `<nav class="agenda-options job-chips" aria-label="Filter zákaziek">${chips.map(([value,label,count])=>`<button type="button" class="chip ${value===filter?'active':''}" data-action="jobs-view" data-filter="${e(value)}" aria-pressed="${value===filter}"><span>${e(label)}</span>${count===undefined?'':`<b>${count}</b>`}</button>`).join('')}</nav>`;
}
