import { getContext, setContext } from 'svelte';
import { detectLocale, getMessages, isLocale } from './catalog';
import type { Locale } from './types';

export const LOCALE_STORAGE_KEY = 'webstpa-locale';
const contextKey = Symbol('WebSTPA locale');
const browserLocale = () => detectLocale([navigator.language]);

function initialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // Preferences should still work for the session when storage is blocked.
  }
  return browserLocale();
}

export class I18n {
  private current = $state<Locale>(initialLocale());
  get locale() { return this.current; }

  m = $derived(getMessages(this.current));
  private date = $derived(new Intl.DateTimeFormat(this.current, { dateStyle: 'medium', timeStyle: 'short' }));
  private number = $derived(new Intl.NumberFormat(this.current));

  formatDate(iso: string) {
    return this.date.format(new Date(iso));
  }

  formatNumber(value: string | number | bigint) {
    return this.number.format(value as number | bigint | `${number}`);
  }

  private apply(locale: Locale) {
    this.current = locale;
    document.documentElement.lang = locale;
  }

  setLocale(locale: Locale) {
    this.apply(locale);
    try { localStorage.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* Keep the session preference. */ }
  }

  start() {
    this.apply(this.current);
    const sync = (event: StorageEvent) => {
      if ((event.key === LOCALE_STORAGE_KEY || event.key === null) && event.storageArea === localStorage) {
        this.apply(isLocale(event.newValue) ? event.newValue : browserLocale());
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }
}

export function provideI18n() {
  return setContext(contextKey, new I18n());
}

export function useI18n() {
  return getContext<I18n>(contextKey);
}
