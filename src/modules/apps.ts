import {APPS} from '../lib/commerce.js';
import {e,icon} from '../ui.js';
import {resolvedTheme} from '../lib/theme.js';
export type EmbeddedKind='quotes'|'rs2'|'doklad';
const TITLES:Record<EmbeddedKind,string>={quotes:'Cenové ponuky',rs2:'RS2 – revízne správy',doklad:'Príjmový doklad'};
/** Address of an embedded application in Spektra mode: it then uses the shared theme and hides its own header. */
export function embeddedUrl(kind:EmbeddedKind):string{const url=new URL(APPS[kind]);url.searchParams.set('spektra','1');url.searchParams.set('theme',resolvedTheme());return url.href;}
export function embeddedApp(kind:EmbeddedKind):string{
 const title=TITLES[kind];
 return `<section class="panel app-module"><div class="module-bar"><strong>${e(title)}</strong><a class="btn ghost module-open" href="${e(APPS[kind])}" target="_blank" rel="noopener noreferrer" title="Otvoriť na celej obrazovke">${icon('external')}<span>Celá obrazovka</span></a></div><iframe class="module-frame" data-agenda="${kind}" src="${e(embeddedUrl(kind))}" title="${e(title)}" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe></section>`;
}

export function sppRevisionPage():string{
 return `<section class="panel app-module"><iframe class="module-frame spp-frame" src="./spp-app.html" title="SPP – revízne správy" loading="eager" referrerpolicy="same-origin"></iframe></section>`;
}

export function testsPage():string{
 return `<section class="panel app-module"><iframe class="module-frame spp-frame tests-frame" src="./skusky-app.html" title="Tlakové skúšky – protokoly" loading="eager" referrerpolicy="same-origin"></iframe></section>`;
}
