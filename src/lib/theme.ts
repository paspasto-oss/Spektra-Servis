/** Spektra · svetlý / tmavý / automatický vzhľad, spoločný pre všetky agendy. */
export type ThemeChoice = 'auto' | 'light' | 'dark';
const KEY = 'spektra-theme';
export const THEME_LABELS: Record<ThemeChoice, string> = { auto: 'Podľa systému', light: 'Svetlý', dark: 'Tmavý' };
export function themeChoice(): ThemeChoice {
  try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; }
}
export function resolvedTheme(choice = themeChoice()): 'light' | 'dark' {
  if (choice !== 'auto') return choice;
  try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch { return 'light'; }
}
/** Nastaví vzhľad tejto stránky a pošle ho vloženým agendám (Ponuky, RS2, SPP, Príjmový doklad). */
export function applyTheme(choice = themeChoice()): 'light' | 'dark' {
  const theme = resolvedTheme(choice);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#1c2225' : '#c20000');
  for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe.module-frame')) {
    try { const origin = new URL(frame.src, location.href).origin; frame.contentWindow?.postMessage({ type: 'spektra-theme', theme }, origin === 'null' ? '*' : origin); } catch { /* rámec sa ešte načítava */ }
  }
  return theme;
}
export function setThemeChoice(choice: ThemeChoice): void {
  try { if (choice === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* súkromný režim: platí do zatvorenia */ }
  applyTheme(choice);
}
export function watchSystemTheme(): void {
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themeChoice() === 'auto') applyTheme(); }); } catch { /* starý prehliadač */ }
}
