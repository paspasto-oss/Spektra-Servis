import { DEVICE_TYPES, deviceName, isOpen, type Customer, type Data, type Device, type Job } from '../domain.js';
import { dateLabel, localDate, today } from './calendar.js';

export const LEAD_DAYS = 30;
export const REMINDER_CONTACT = { firm: 'Spektra install s.r.o.', shop: 'Hollého 210/57, 015 01 Rajec', phone: '0918 109 234' };
export type ReminderState = 'ready' | 'sent' | 'no-email' | 'opted-out';
export interface Reminder { device: Device; customer: Customer; days: number; state: ReminderState }

/** Rovnaký deň o n mesiacov; 31. 1. + 1 mesiac = posledný deň februára. */
export function addMonths(day: string, months: number): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86400000);

/** Zariadenia so servisom do 30 dní alebo po termíne, ktoré ešte nemajú dohodnutý výjazd. */
export function dueReminders(data: Data, now = today()): Reminder[] {
  const planned = new Set(data.jobs.filter(j => isOpen(j) && j.start && j.kind === 'servis' && localDate(j.start).slice(0, 10) >= now).map(j => j.deviceId));
  return data.devices.flatMap(device => {
    if (device.archived || !device.nextService || planned.has(device.id)) return [];
    const days = daysBetween(now, device.nextService), customer = data.customers.find(c => c.id === device.customerId);
    if (days > LEAD_DAYS || !customer || customer.archived) return [];
    const state: ReminderState = customer.noReminders ? 'opted-out' : device.serviceNotice?.due === device.nextService ? 'sent' : customer.email.includes('@') ? 'ready' : 'no-email';
    return [{ device, customer, days, state }];
  }).sort((a, b) => a.days - b.days);
}
export function reminderMail(r: Pick<Reminder, 'device' | 'customer' | 'days'>): { subject: string; text: string } {
  const what = DEVICE_TYPES[r.device.type].toLocaleLowerCase('sk') + ' ' + deviceName(r.device), due = dateLabel(r.device.nextService);
  return {
    subject: 'Ročný servis: ' + deviceName(r.device),
    text: ['Dobrý deň,', '',
      r.days < 0 ? 'dňa ' + due + ' uplynul termín ročného servisu vášho zariadenia: ' + what + '.' : 'do ' + due + ' je potrebné vykonať ročný servis vášho zariadenia: ' + what + '.',
      ...(r.device.location ? ['Miesto: ' + r.device.location] : []), '',
      'Pri servise zariadenie skontrolujeme a vyčistíme. Termín si dohodnite odpoveďou na tento e-mail alebo na čísle ' + REMINDER_CONTACT.phone + '.', '',
      'S pozdravom', REMINDER_CONTACT.firm, REMINDER_CONTACT.shop, '',
      'Ak si pripomienky servisu neželáte, odpíšte NIE.'].join('\n')
  };
}
export const mailtoLink = (to: string, mail: { subject: string; text: string }): string =>
  'mailto:' + encodeURIComponent(to).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(mail.subject) + '&body=' + encodeURIComponent(mail.text.replace(/\n/g, '\r\n'));

/** Návrh, či dokončená zákazka bola ročný servis. Oprava poruchy termín neposúva, technik to vždy vidí a môže zmeniť. */
export function looksAnnual(job: Pick<Job, 'kind' | 'title' | 'status'>, device?: Device, now = today()): boolean {
  if (!device || job.status === 'done') return false;
  if (job.kind === 'montaz') return true;
  if (job.kind !== 'servis') return false;
  return /ročn|prehliad|pravideln/i.test(job.title) || (!!device.nextService && Math.abs(daysBetween(now, device.nextService)) <= 60);
}
/** Ďalší servis rok po vykonaní. Neskorší ručne zadaný termín sa neskracuje. */
export function nextServiceAfter(device: Device, job: Pick<Job, 'start'>, now = today()): string {
  const visit = job.start ? localDate(job.start).slice(0, 10) : now, next = addMonths(visit > now ? now : visit, 12);
  return device.nextService > next ? device.nextService : next;
}
