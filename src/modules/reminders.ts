import { DEVICE_TYPES, deviceName, type Data } from '../domain.js';
import { dateLabel } from '../lib/calendar.js';
import { dueReminders, reminderMail, type Reminder } from '../lib/service-reminders.js';
import { button, e, empty } from '../ui.js';

const LABEL = { ready: 'Pripravené na odoslanie', sent: 'Výzva odoslaná', 'no-email': 'Chýba e-mail', 'opted-out': 'Neželá si pripomienky' } as const;
const when = (days: number): string => days < 0 ? 'po termíne ' + -days + ' dní' : days === 0 ? 'dnes' : 'o ' + days + ' dní';
function card(r: Reminder, viaGmail: boolean): string {
  const id = `data-id="${e(r.device.id)}"`, mail = reminderMail(r), phone = r.customer.phone, notice = r.device.serviceNotice;
  const send = r.state === 'ready' ? button(viaGmail ? 'Odoslať z Gmailu' : 'Otvoriť e-mail', 'service-mail', '', 'btn primary', id) : '';
  const mark = r.state === 'ready' && !viaGmail ? button('Už som odoslal', 'service-mail-done', 'check', 'btn ghost', id) : '';
  return `<article class="panel customer-card service-reminder"><div class="customer-top"><strong>${e(dateLabel(r.device.nextService))} · ${e(when(r.days))}</strong><span class="tag">${e(LABEL[r.state])}</span></div><h2>${e(r.customer.name || r.customer.company)}</h2><p class="muted">${e(DEVICE_TYPES[r.device.type])} ${e(deviceName(r.device))}</p><p class="muted">${e(r.customer.email || 'E-mail neuvedený')}</p>
  ${r.state === 'sent' && notice ? `<p class="tiny muted">Odoslané ${e(dateLabel(notice.sentAt))} na ${e(notice.to)}</p>` : ''}${r.state === 'ready' ? `<details><summary>Text e-mailu</summary><p class="service-mail-text">${e(mail.text)}</p></details>` : ''}
  <div class="card-actions">${send}${mark}${phone && /^[+\d\s()-]+$/.test(phone) ? `<a class="btn secondary" href="tel:${e(phone.replace(/[^+\d]/g, ''))}">Zavolať</a>` : ''}${button('Naplánovať', 'service-plan', 'calendar', 'btn secondary', id)}${r.state === 'no-email' ? button('Doplniť e-mail', 'edit-customer', 'edit', 'btn ghost', `data-id="${e(r.customer.id)}"`) : ''}</div></article>`;
}
export function remindersList(data: Data, viaGmail: boolean): string {
  const rows = dueReminders(data);
  return `<p class="inline-note">Servisy do 30 dní a po termíne, ktoré ešte nemajú naplánovaný výjazd. ${viaGmail ? 'E-mail odíde z pripojeného Gmailu až po vašom potvrdení.' : 'E-mail sa otvorí predvyplnený vo vašej poštovej aplikácii, odošlete ho vy.'}</p><div class="customer-grid">${rows.map(r => card(r, viaGmail)).join('') || empty('Žiadny servis v najbližších 30 dňoch', 'Termín sa nastaví po dokončení ročného servisu alebo na karte zariadenia.', '', 'calendar')}</div>`;
}
