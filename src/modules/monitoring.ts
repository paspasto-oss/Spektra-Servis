import {icon} from '../ui.js';

export const MONITORING_URL = 'https://spektra-kotly-monitoring.vercel.app/';

/** Monitoring keeps its own authenticated session in a top-level tab. */
export function monitoringPage(): string {
  return `<div class="page-heading"><div><div class="eyebrow">VZDIALENÝ DOHĽAD</div><h1>Monitoring kotlov</h1><p>Prevádzka zákazníckych kotlov pripojených cez TECH eModul.</p></div></div>
  <section class="panel monitoring-launch" aria-labelledby="monitoring-title">
    <div class="monitoring-symbol">${icon('boiler')}</div>
    <div><h2 id="monitoring-title">Stav kotlov a priebeh prevádzky</h2><p>Teploty, jas snímača ohňa, výkon ventilátora a stav čerpadiel. V grafe môžete porovnať viac hodnôt a zobraziť ich pod kurzorom.</p>
    <a class="btn primary" href="${MONITORING_URL}" target="_blank" rel="noopener noreferrer" aria-describedby="monitoring-open-note">${icon('external')}<span>Otvoriť monitoring</span></a>
    <p class="muted" id="monitoring-open-note">Otvorí sa v novej karte. Prihláste sa heslom pre monitoring; zákazníkov a ich API kľúče spravujete tam.</p></div>
  </section>`;
}
