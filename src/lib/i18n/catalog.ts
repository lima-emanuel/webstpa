import { en } from './en';
import { errorMessages, ptBr } from './pt-br';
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

const typeNames: ReadonlyMap<string, string> = new Map([
  ['string', 'texto'], ['number', 'número'], ['int', 'número inteiro'], ['undefined', 'valor ausente'],
  ['null', 'valor nulo'], ['object', 'objeto'], ['array', 'lista'], ['boolean', 'valor booleano']
]);

const nativeErrors: ReadonlyMap<string, string> = new Map([
  ['SecurityError', 'O navegador bloqueou o acesso.'],
  ['NotAllowedError', 'O navegador não concedeu a permissão solicitada.'],
  ['QuotaExceededError', 'O limite de armazenamento do navegador foi atingido.'],
  ['NotReadableError', 'Não foi possível ler o arquivo ou o dispositivo de armazenamento.'],
  ['NoModificationAllowedError', 'O armazenamento local não pode ser modificado neste momento.']
]);

const sqliteErrors: ReadonlyMap<string, string> = new Map([
  ['BUSY', 'O banco de dados está em uso.'],
  ['LOCKED', 'O banco de dados está bloqueado.'],
  ['READONLY', 'O banco de dados está em modo somente leitura.'],
  ['IOERR', 'O banco de dados não pôde ler ou gravar dados.'],
  ['CORRUPT', 'O banco de dados está corrompido.'],
  ['FULL', 'Não há espaço disponível para gravar no banco de dados.'],
  ['CANTOPEN', 'Não foi possível abrir o banco de dados.'],
  ['CONSTRAINT', 'A operação viola uma restrição do banco de dados.'],
  ['NOTADB', 'O arquivo não é um banco de dados SQLite válido.']
]);

function validationMessage(message: string) {
  const exact = errorMessages.get(message);
  if (exact) return exact;
  const m = ptBr.errors;
  const type = /^Invalid input: expected (\w+), received (\w+)$/.exec(message);
  if (type) return m.invalidType(typeNames.get(type[1]) ?? type[1], typeNames.get(type[2]) ?? type[2]);
  const expected = /^Invalid input: expected (.+)$/.exec(message);
  if (expected) return m.invalidValue(expected[1]);
  const options = /^Invalid option: expected one of (.+)$/.exec(message);
  if (options) return m.invalidOption(options[1]);
  const size = /^Too (big|small): expected \w+ to (?:have|be) (.+)$/.exec(message);
  if (size) {
    const limit = size[2].replace(/^<=/, '≤ ').replace(/^>=/, '≥ ')
      .replace(/characters$/, 'caracteres').replace(/items$/, 'itens');
    return size[1] === 'big' ? m.tooBig(limit) : m.tooSmall(limit);
  }
  const keys = /^Unrecognized keys?: (.+)$/.exec(message);
  if (keys) return m.unrecognized(keys[1]);
  const slot = /^Diagram attachment slot (\d+) is used more than once$/.exec(message);
  if (slot) return m.slotUsed(slot[1]);
}

function localizeZodError(message: string) {
  try {
    const issues: unknown = JSON.parse(message);
    if (!Array.isArray(issues)) return;
    return issues.slice(0, 5).flatMap((issue) => {
      if (!issue || typeof issue.message !== 'string' || !Array.isArray(issue.path)) return [];
      const path = issue.path.filter((part: unknown) => typeof part === 'string' || typeof part === 'number').join(' / ');
      const field = path === 'name' ? ptBr.common.name : path === 'description' ? ptBr.common.description : path;
      return [`${field || ptBr.errors.project}: ${validationMessage(issue.message) ?? issue.message}`];
    }).join('; ') || undefined;
  } catch {
    // A worker can only send the serialized error; preserve an unfamiliar representation.
    return undefined;
  }
}

export function localizeError(error: unknown, locale: Locale = 'en'): string {
  const message = error instanceof Error ? error.message : String(error);
  if (locale === 'en') return message;

  const exact = validationMessage(message);
  if (exact) return exact;

  const sqlite = /^SQLITE_([A-Z]+)(?:[_:\s]|$)/.exec(message);
  if (sqlite) return sqliteErrors.get(sqlite[1]) ?? message;
  const native = error instanceof Error ? nativeErrors.get(error.name) : undefined;
  if (native) return native;
  if (error instanceof Error && error.name === 'ZodError') return localizeZodError(message) ?? message;

  // Portable project validation carries the field/row in its serialized message.
  return message.split('; ').map((part) => {
    const issue = /^([^:]+): (.+)$/.exec(part);
    if (!issue) return part;
    const translated = validationMessage(issue[2]);
    if (!translated) return part;
    const field = issue[1].replace(/, row (\d+)/, (_, row: string) => `, ${ptBr.errors.row(row)}`);
    return `${field === 'Project' ? ptBr.errors.project : field}: ${translated}`;
  }).join('; ');
}
