import { en } from './en';
import { ptBr } from './pt-br';
import type { Locale, Messages } from './types';

export const locales = ['en', 'pt-BR'] as const;

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'pt-BR';
}

export function detectLocale(languages: readonly string[] = []): Locale {
  return languages[0]?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

export function getMessages(locale: Locale = 'en'): Messages {
  return locale === 'pt-BR' ? ptBr : en;
}
