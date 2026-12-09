import { expect, test } from 'vitest';
import { detectLocale, getMessages, isLocale, localizeError } from '../src/lib/i18n/catalog';
import { parseProject } from '../src/lib/domain/stpa-schema';
import { sampleProject } from './test-data';

test('uses only the primary browser language and recognizes supported persisted values', () => {
  for (const language of ['pt-BR', 'pt-PT', 'pt', 'PT-br']) {
    expect(detectLocale([language])).toBe('pt-BR');
  }
  for (const languages of [[], ['en-US'], ['fr-FR', 'pt-BR']]) {
    expect(detectLocale(languages)).toBe('en');
  }
  expect(isLocale('pt-BR')).toBe(true);
  expect(isLocale('en')).toBe(true);
  expect(isLocale('pt-PT')).toBe(false);
  expect(isLocale(null)).toBe(false);
});

test('keeps the catalogs structurally identical and the translated strings nonempty', () => {
  const invariant = new Set(['enums.componentKind.sensor', 'domain.sanity.childSuffix.sensor', 'projectNav.stride']);
  function compare(english: unknown, portuguese: unknown, path = '') {
    expect(typeof portuguese, path).toBe(typeof english);
    if (typeof english === 'string') {
      expect(english.trim(), path).not.toBe('');
      expect((portuguese as string).trim(), path).not.toBe('');
      if (!invariant.has(path) && !/\.patterns\..*\.0$/.test(path)) {
        expect(portuguese, path).not.toBe(english);
      }
    } else if (english && typeof english === 'object') {
      const translated = portuguese as Record<string, unknown>;
      expect(Object.keys(translated).sort(), path).toEqual(Object.keys(english).sort());
      for (const [key, value] of Object.entries(english)) {
        compare(value, translated[key], path ? `${path}.${key}` : key);
      }
    }
  }
  compare(getMessages('en'), getMessages('pt-BR'));
});

test.each([
  ['Persistent browser storage and tab locking are required. Try a regular browser window.', 'O armazenamento persistente'],
  ['The database worker could not start.', 'Não foi possível iniciar'],
  ['The database worker did not respond.', 'não respondeu'],
  ['Unable to open persistent storage.', 'Não foi possível abrir'],
  ['Unable to lock persistent storage.', 'Não foi possível bloquear'],
  ['This tab does not own the local workspace.', 'Esta aba não tem acesso exclusivo'],
  ['The workspace could not be handed off.', 'Não foi possível transferir'],
  ['The local workspace is closed.', 'está fechada'],
  ['Project not found.', 'Projeto não encontrado'],
  ['This workspace was created by an unsupported WebSTPA version.', 'versão incompatível'],
  ['Invalid SQLite backup size.', 'tamanho inválido'],
  ['This file is not a SQLite workspace backup.', 'não é um backup SQLite'],
  ['This is not a compatible WebSTPA workspace backup.', 'não é compatível'],
  ['The project changed in another operation. Reopen it to edit the current version.', 'Outra operação alterou o projeto'],
  ['Choose an internal controller and one of its control actions.', 'Selecione um controlador interno'],
  ['Missing required OPFS APIs.', 'APIs de OPFS'],
  ['SQLITE_CANTOPEN: unable to open database file', 'Não foi possível abrir o banco de dados'],
  ['SQLITE_IOERR_WRITE: disk I/O error', 'não pôde ler ou gravar dados'],
  ['Choose a .stpa project file.', 'Selecione um arquivo de projeto'],
  ['The project file exceeds 32 MiB.', 'excede 32 MiB'],
  ['This project file does not contain valid JSON. Choose an intact .stpa file.', 'não contém JSON válido'],
  ['This project exceeds the .stpa limit. Use a workspace backup instead.', 'excede o limite'],
  ['Write permission was not granted. Use Save As to choose another file.', 'permissão de gravação não foi concedida']
])('localizes a known boundary error: %s', (message, translation) => {
  expect(localizeError(new Error(message), 'pt-BR')).toContain(translation);
  expect(localizeError(new Error(message))).toBe(message);
});

test('preserves unknown and already localized errors and translates serialized schema issues', () => {
  expect(localizeError('Unexpected: hardware stopped; retry', 'pt-BR')).toBe('Unexpected: hardware stopped; retry');
  expect(localizeError('Projeto não encontrado.', 'pt-BR')).toBe('Projeto não encontrado.');
  expect(localizeError(new DOMException('Storage not allowed', 'SecurityError'), 'pt-BR')).toBe('O navegador bloqueou o acesso.');

  const { file, data, uca } = sampleProject();
  data.ucas[0] = { ...uca, origin: 'rule', is_hazardous: 0 };
  try {
    parseProject(file);
    expect.unreachable('The portable schema should reject a non-hazardous rule');
  } catch (error) {
    expect(localizeError(error, 'pt-BR')).toBe('ucas, linha 1 (origin): As regras devem representar ações perigosas');
  }
  expect(localizeError('schemaVersion: Invalid input: expected 1; project / id: Invalid UUID', 'pt-BR'))
    .toBe('schemaVersion: Entrada inválida: valor esperado: 1; project / id: UUID inválido');
});
