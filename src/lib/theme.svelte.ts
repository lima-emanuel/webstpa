import { getContext, setContext } from 'svelte';

export type Theme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'webstpa-theme';
const contextKey = Symbol('WebSTPA theme');
const colorScheme = '(prefers-color-scheme: dark)';
const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';

function storedTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

export class ThemeController {
  private preference = storedTheme();
  private mode = $state<Theme>(this.preference ??
    (typeof window !== 'undefined' && window.matchMedia(colorScheme).matches ? 'dark' : 'light'));

  get current() { return this.mode; }

  private apply(theme: Theme) {
    this.mode = theme;
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b191d' : '#123036');
  }

  toggle() {
    const next = this.mode === 'dark' ? 'light' : 'dark';
    this.preference = next;
    this.apply(next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* Keep the session preference. */ }
  }

  start() {
    const system = window.matchMedia(colorScheme);
    this.apply(this.preference ?? (system.matches ? 'dark' : 'light'));
    const sync = (event: StorageEvent) => {
      if ((event.key === THEME_STORAGE_KEY || event.key === null) && event.storageArea === localStorage) {
        this.preference = isTheme(event.newValue) ? event.newValue : undefined;
        this.apply(this.preference ?? (system.matches ? 'dark' : 'light'));
      }
    };
    const followSystem = (event: MediaQueryListEvent) => {
      if (!this.preference) this.apply(event.matches ? 'dark' : 'light');
    };
    window.addEventListener('storage', sync);
    system.addEventListener('change', followSystem);
    return () => {
      window.removeEventListener('storage', sync);
      system.removeEventListener('change', followSystem);
    };
  }
}

export function provideTheme() {
  return setContext(contextKey, new ThemeController());
}

export function useTheme() {
  return getContext<ThemeController>(contextKey);
}
