import { fileOpen, fileSave, type FileWithHandle, type FileSystemHandle } from 'browser-fs-access';
import { asset } from '$app/paths';
import { del, get, set } from 'idb-keyval';
import { getMessages, localizeError } from '../i18n/catalog';
import type { Locale } from '../i18n/types';
import { fileLimit, parseProject, type StpaFile } from './stpa-schema';

export interface FileLink {
  handle?: FileSystemFileHandle;
  savedRevision: string;
}
const projectOptions = { extensions: ['.stpa'], mimeTypes: ['application/json'] };
const workspaceOptions = { extensions: ['.sqlite'], mimeTypes: ['application/vnd.sqlite3'] };

export const workspaceScope = () => new URL('.', new URL(asset('icon-192.png'), location.href)).pathname;
const key = (id: string) => `webstpa-file:${workspaceScope()}:${id}`;
export const isCanceled = (error: unknown) => error instanceof Error && error.name === 'AbortError';

export async function getFileLink(id: string, generation: string | undefined) {
  if (!generation) return;
  const link = await get<FileLink & { generation?: string }>(key(id)).catch(() => undefined);
  return link?.generation === generation ? link : undefined;
}
export async function rememberFileLink(id: string, generation: string | undefined, link: FileLink) {
  if (!generation) return;
  await set(key(id), { ...link, generation }).catch(async () => {
    await set(key(id), { savedRevision: link.savedRevision, generation }).catch(() => undefined);
  });
}
export async function forgetFileLink(id: string) {
  await del(key(id));
}
export const chooseProjectFile = (locale: Locale = 'en') =>
  fileOpen({ ...projectOptions, description: getMessages(locale).workspace.projectFile });
export const chooseBackup = (locale: Locale = 'en') =>
  fileOpen({ ...workspaceOptions, description: getMessages(locale).workspace.backupFile });

export async function readProjectFile(file: FileWithHandle, locale: Locale = 'en'): Promise<StpaFile> {
  const m = getMessages(locale).workspace;
  if (!file.name.toLowerCase().endsWith('.stpa')) throw new Error(m.wrongExtension);
  if (file.size > fileLimit) throw new Error(m.fileTooLarge);
  const text = await file.text();
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new Error(m.invalidJson);
  }
  try {
    return parseProject(input);
  } catch (error) {
    if (locale === 'en') throw error;
    throw new Error(localizeError(error, locale), { cause: error });
  }
}

function filename(name: string, fallback: string) {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 120) || fallback;
}

export async function writeProjectFile(snapshot: StpaFile, existing?: FileSystemFileHandle, locale: Locale = 'en'): Promise<FileLink> {
  const m = getMessages(locale).workspace;
  const payload = new Blob([JSON.stringify({ ...snapshot, exportedAt: new Date().toISOString() }, null, 2) + '\n'],
    { type: 'application/json' });
  if (payload.size > fileLimit) throw new Error(m.exportTooLarge);
  let handle = existing;
  if (handle) {
    const permissions = handle as FileSystemFileHandle & FileSystemHandle;
    const mode = { mode: 'readwrite' } as const;
    if (await permissions.queryPermission(mode) !== 'granted' && await permissions.requestPermission(mode) !== 'granted') {
      throw new Error(m.noWritePermission);
    }
  }
  handle = await fileSave(payload, { ...projectOptions, description: m.projectFile, fileName: `${filename(snapshot.project.name, m.projectFile)}.stpa` },
    handle, Boolean(handle)) ?? undefined;
  return { handle, savedRevision: snapshot.project.updated_at };
}

export function saveBackup(bytes: Promise<Uint8Array>, locale: Locale = 'en') {
  const m = getMessages(locale).workspace;
  const blob = bytes.then((value) => new Blob([new Uint8Array(value)], { type: 'application/vnd.sqlite3' }));
  // If the picker is canceled before awaiting the data, avoid an orphaned rejection.
  void blob.catch(() => undefined);
  return fileSave(blob, { ...workspaceOptions, description: m.backupFile, fileName: m.backupFilename });
}

export function listenForLaunch(handler: (file: FileWithHandle) => void, onError: (error: unknown) => void) {
  const queue = (window as Window & {
    launchQueue?: { setConsumer(consumer: (params: { files: FileSystemFileHandle[] }) => void): void }
  }).launchQueue;
  let active = true;
  queue?.setConsumer(({ files }) => {
    void (async () => {
      for (const handle of files) {
        const file = await handle.getFile();
        if (active) handler(Object.assign(file, { handle }));
      }
    })().catch(onError);
  });
  return () => { active = false; };
}
