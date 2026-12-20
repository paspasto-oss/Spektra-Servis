import { type Data, type Job, STATUSES, matches, deviceName } from '../domain.js';
import { heading, button, searchBox, jobCard, empty, type ViewState, e } from '../ui.js';
import { localDate, today } from '../lib/calendar.js';
import { jobFilterChips } from './navigation.js';

const isOpen = (j: Job): boolean => !['done', 'cancelled'].includes(j.status);

/** Splits jobs into what a technician needs first: today, upcoming, unscheduled, then history. */
export function groupJobs(list: Job[], day = today()): [string, Job[]][] {
  const dayOf = (j: Job): string => (j.start ? localDate(j.start).slice(0, 10) : '');
  const byStart = (a: Job, b: Job): number => a.start.localeCompare(b.start);
  const todayJobs = list.filter(j => dayOf(j) === day).sort(byStart);
  const upcoming = list.filter(j => dayOf(j) > day).sort(byStart);
  const unscheduled = list.filter(j => !j.start).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const past = list.filter(j => j.start && dayOf(j) < day).sort((a, b) => b.start.localeCompare(a.start));
  const pastOpen = past.filter(isOpen), pastDone = past.filter(j => !isOpen(j));
  return ([['Po termíne, stále otvorené', pastOpen], ['Dnes', todayJobs], ['Nadchádzajúce', upcoming], ['Bez termínu', unscheduled], ['Staršie', pastDone]] as [string, Job[]][]).filter(([, jobs]) => jobs.length);
}

export function jobsPage(data: Data, state: ViewState): string {
  const ofCustomer = data.jobs.filter(j => !state.selectedCustomer || j.customerId === state.selectedCustomer);
  const found = ofCustomer.filter(j => matches([j.number, j.title, j.address, data.customers.find(c => c.id === j.customerId)?.name, deviceName(data.devices.find(d => d.id === j.deviceId))].join(' '), state.query));
  const list = found.filter(j => !state.filter || (state.filter === 'open' ? isOpen(j) : j.status === state.filter));
  const counts = { open: found.filter(isOpen).length, done: found.filter(j => j.status === 'done').length, all: found.length };
  const groups = groupJobs(list);
  const customer = data.customers.find(c => c.id === state.selectedCustomer);
  return heading('SERVIS A REVÍZIE', 'Zákazky', 'Od prvého dopytu po dokončený výjazd.', button('Revízie RS2 / SPP', 'route-revisions', 'shield', 'btn secondary') + button('Nová zákazka', 'new-job', 'plus', 'btn primary')) +
  `${state.selectedCustomer ? `<div class="inline-note customer-filter-note">História zákazníka <strong>${e(customer?.name || customer?.company || '')}</strong>. ${button('Zobraziť všetky zákazky', 'clear-customer', '', 'btn ghost')}</div>` : ''}${jobFilterChips(state.filter, counts)}<div class="toolbar">${searchBox(state.query, 'Zákazka, zákazník, zariadenie…')}<label class="filter-label">Stav<select id="job-filter"><option value="">Všetky zákazky</option><option value="open" ${state.filter === 'open' ? 'selected' : ''}>Otvorené</option>${Object.entries(STATUSES).map(([id, label]) => `<option value="${id}" ${state.filter === id ? 'selected' : ''}>${e(label)}</option>`).join('')}</select></label><span class="count">${list.length} záznamov</span></div>
  ${list.length ? groups.map(([title, jobs]) => `<section class="panel jobs-panel job-group"><h2 class="job-group-title">${e(title)} <span>${jobs.length}</span></h2>${jobs.map(j => jobCard(j, data)).join('')}</section>`).join('') : `<section class="panel jobs-panel">${data.jobs.length ? empty('Nič nezodpovedá filtru', 'Skúste iný stav alebo zmeňte hľadaný text.', button('Zobraziť všetky', 'jobs-view', '', 'btn secondary', 'data-filter=""')) : empty('Zatiaľ tu nie sú zákazky', 'Začnite zákazníkom a priraďte mu zariadenie alebo výjazd.', button('Vytvoriť zákazku', 'new-job', 'plus'))}</section>`}`;
}
