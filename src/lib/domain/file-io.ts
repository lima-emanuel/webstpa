import { fileOpen, fileSave, type FileWithHandle, type FileSystemHandle } from 'browser-fs-access';
import { asset } from '$app/paths';
import { del, get, set } from 'idb-keyval';
import { fileLimit, parseProject, type StpaFile } from './stpa-schema';

export interface FileLink {
  handle?: FileSystemFileHandle;
  savedRevision: string;
}
const projectOptions = { extensions: ['.stpa'], mimeTypes: ['application/json'], description: 'WebSTPA project' };
const workspaceOptions = { extensions: ['.sqlite'], mimeTypes: ['application/vnd.sqlite3'], description: 'WebSTPA workspace' };

export const workspaceScope = () => new URL('.', new URL(asset('icon-192.png'), location.href)).pathname;
const key = (id: string) => `webstpa-file:${workspaceScope()}:${id}`;
export const isCanceled = (error: unknown) => error instanceof Error && error.name === 'AbortError';

export async function getFileLink(id: string) {
  return get<FileLink>(key(id)).catch(() => undefined);
}
export async function rememberFileLink(id: string, link: FileLink) {
  await set(key(id), link).catch(async () => {
    await set(key(id), { savedRevision: link.savedRevision }).catch(() => undefined);
  });
}
export async function forgetFileLink(id: string) {
  await del(key(id)).catch(() => undefined);
}
export const chooseProjectFile = () => fileOpen(projectOptions);
export const chooseBackup = () => fileOpen(workspaceOptions);

export async function readProjectFile(file: FileWithHandle): Promise<StpaFile> {
  if (!file.name.toLowerCase().endsWith('.stpa')) throw new Error('Choose a .stpa project file.');
  if (file.size > fileLimit) throw new Error('The project file exceeds 32 MiB.');
  const text = await file.text();
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new Error('This project file does not contain valid JSON. Choose an intact .stpa file.');
  }
  return parseProject(input);
}

function filename(name: string) {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 120) || 'WebSTPA project';
}

export async function writeProjectFile(snapshot: StpaFile, existing?: FileSystemFileHandle): Promise<FileLink> {
  const payload = new Blob([JSON.stringify({ ...snapshot, exportedAt: new Date().toISOString() }, null, 2) + '\n'],
    { type: 'application/json' });
  if (payload.size > fileLimit) throw new Error('This project exceeds the .stpa limit. Use a workspace backup instead.');
  let handle = existing;
  if (handle) {
    const permissions = handle as FileSystemFileHandle & FileSystemHandle;
    const mode = { mode: 'readwrite' } as const;
    if (await permissions.queryPermission(mode) !== 'granted' && await permissions.requestPermission(mode) !== 'granted') {
      throw new Error('Write permission was not granted. Use Save As to choose another file.');
    }
  }
  handle = await fileSave(payload, { ...projectOptions, fileName: `${filename(snapshot.project.name)}.stpa` },
    handle, Boolean(handle)) ?? undefined;
  return { handle, savedRevision: snapshot.project.updated_at };
}

export function saveBackup(bytes: Promise<Uint8Array>) {
  const blob = bytes.then((value) => new Blob([new Uint8Array(value)], { type: 'application/vnd.sqlite3' }));
  // If the picker is canceled before awaiting the data, avoid an orphaned rejection.
  void blob.catch(() => undefined);
  return fileSave(blob, { ...workspaceOptions, fileName: 'webstpa-workspace.sqlite' });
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
