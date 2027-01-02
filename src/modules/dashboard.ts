import { type Data } from '../domain.js';
import { today } from '../lib/calendar.js';
import { dueReminders } from '../lib/service-reminders.js';
import { button, type ViewState } from '../ui.js';
import { calendarPage } from './calendar-view.js';

export function dashboard(data: Data, state?: ViewState): string {
  const view: ViewState = state || { route: 'home', query: '', filter: '', customerTab: 'customers', selectedCustomer: '', date: today(), month: today().slice(0, 7), calendarMode: 'week', knowledgeTab: 'all', workspace: 'real' };
  const waiting = dueReminders(data).filter(r => r.state === 'ready' || r.state === 'no-email').length;
  return `<div class="home-planner"><nav class="home-shortcuts" aria-label="Rýchly prístup">${button('Zákazka', 'new-job', 'tool', 'btn primary')}${button('Cenová ponuka', 'route-quotes', 'euro', 'btn secondary')}${button('Revízia', 'route-revisions', 'shield', 'btn secondary')}${button('Monitoring kotlov', 'route-monitoring', 'boiler', 'btn secondary')}</nav>${waiting ? `<div class="service-banner">${button('Servisné výzvy: ' + waiting, 'service-reminders', 'tool', 'btn secondary')}</div>` : ''}${calendarPage(data, { ...view, calendarMode: 'week' })}</div>`;
}
