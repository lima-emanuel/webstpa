import { getContext, setContext } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { uuidv7 } from 'uuidv7';
import { WorkspaceConnection, type WorkspaceStatus } from './db/client';
import type { ImportMode } from './db/repositories/projects';
import { forgetFileLink, getFileLink, isCanceled, readProjectFile, rememberFileLink, workspaceScope, writeProjectFile, type FileLink } from './domain/file-io';
import { type Project, type StpaFile } from './domain/stpa-schema';
import { getMessages, localizeError } from './i18n/catalog';
import type { Locale } from './i18n/types';
import type { FileWithHandle } from 'browser-fs-access';

type ProjectInput = { name: string; description: string };
type IncomingProject = { snapshot: StpaFile; handle?: FileSystemFileHandle; fromFile: boolean };
type Duplicate = IncomingProject & { target: Project | undefined; targetChanged: boolean };
const contextKey = Symbol('WebSTPA workspace');

export function projectPath(id: string) {
  return resolve('/projects/[id]/step1', { id });
}

export class Workspace {
  status = $state<WorkspaceStatus>('starting');
  private storageFailure = $state.raw<string | Error>('');
  private failure = $state.raw<unknown>('');
  private noticeKey = $state<'saved' | 'copied' | 'opened' | 'restored' | 'restoredWithCleanupFailure'>();
  list = $state.raw<Project[]>([]);
  current = $state.raw<StpaFile>();
  link = $state.raw<FileLink>();
  duplicate = $state.raw<Duplicate>();
  writing = $state(false);
  savingFile = $state(false);
  restoring = $state(false);
  connection!: WorkspaceConnection;
  private editQueue = Promise.resolve();
  private requestId = 0;
  private linkGeneration?: string;
  private launches: FileWithHandle[] = [];
  private processingLaunches = false;

  dirty = $derived(Boolean(this.current && this.current.project.updated_at !== this.link?.savedRevision));

  constructor(private readonly getLocale: () => Locale = () => 'en') {}

  private get messages() { return getMessages(this.getLocale()).workspace; }
  get storageMessage() { return localizeError(this.storageFailure, this.getLocale()); }
  get error() { return localizeError(this.failure, this.getLocale()); }
  get notice() { return this.noticeKey ? this.messages[this.noticeKey] : ''; }

  dismissError() { this.failure = ''; }
  dismissNotice() { this.noticeKey = undefined; }

  start() {
    this.connection = new WorkspaceConnection(workspaceScope(), (status, message) => {
      this.status = status;
      this.storageFailure = message ?? '';
      if (status === 'ready') {
        this.run(() => this.refresh());
        void this.drainLaunches();
      } else if (status === 'moved') {
        this.clearSelection();
        this.duplicate = undefined;
      }
    });
    void this.connection.connect();
    return () => this.connection.dispose();
  }

  run(operation: () => Promise<unknown>) {
    this.dismissError();
    void operation().catch((error: unknown) => this.report(error));
  }
  report(error: unknown) {
    if (!isCanceled(error)) this.failure = error;
  }

  async refresh() {
    this.list = await this.connection.run((api) => api.list());
  }

  async select(id: string) {
    if (this.current?.project.id === id) return;
    this.clearSelection();
    const request = this.requestId;
    const [snapshot, generation] = await this.connection.run((api) =>
      Promise.all([api.get(id), api.fileLinkGeneration()]));
    const link = snapshot ? await getFileLink(id, generation) : undefined;
    if (request !== this.requestId) return;
    this.linkGeneration = generation;
    this.current = snapshot;
    this.link = link;
  }

  clearSelection() {
    this.requestId++;
    this.current = undefined;
    this.link = undefined;
    this.linkGeneration = undefined;
  }

  create(input: ProjectInput) {
    return this.changeWorkspace(async () => {
      const time = new Date().toISOString();
      const record = await this.connection.run((api) =>
        api.create({ ...input, id: uuidv7(), created_at: time, updated_at: time }));
      await this.refresh();
      await goto(projectPath(record.id));
    });
  }

  remove(id: string) {
    return this.changeWorkspace(async () => {
      await this.connection.run(async (api) => {
        await api.remove(id);
        await forgetFileLink(id).catch(() => undefined);
      });
      if (this.duplicate?.target?.id === id) {
        this.duplicate = { ...this.duplicate, target: undefined, targetChanged: true };
      }
      if (this.current?.project.id === id) {
        this.clearSelection();
        await goto(resolve('/'));
      }
      await this.refresh();
    });
  }

  private enqueue<T>(operation: () => Promise<T>) {
    const pending = this.editQueue.then(operation);
    this.editQueue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  private changeWorkspace<T>(operation: () => Promise<T>) {
    if (this.restoring) return Promise.reject(new Error(this.messages.restorePending));
    return this.enqueue(operation);
  }

  edit(transform: (snapshot: StpaFile) => void, id = this.current?.project.id) {
    return this.changeWorkspace(async () => {
      if (!id) throw new Error(this.messages.openFirst);
      const active = this.current?.project.id === id ? this.current : await this.connection.run((api) => api.get(id));
      if (!active) throw new Error(this.messages.notFound);
      const snapshot = structuredClone(active);
      transform(snapshot);
      this.writing = true;
      try {
        snapshot.project = await this.connection.run((api) => api.save(snapshot, active.project.updated_at));
        if (this.current?.project.id === id) this.current = snapshot;
        this.list = [snapshot.project, ...this.list.filter((project) => project.id !== id)];
      } finally {
        this.writing = false;
      }
    });
  }

  async restore(bytes: Uint8Array) {
    if (this.restoring || this.savingFile) throw new Error(this.messages.filePending);
    this.restoring = true;
    try {
      await this.enqueue(async () => {
        const cleanupFailed = await this.connection.run(async (api) => {
          const previous = await api.list();
          const restored = await api.restore(bytes);
          this.clearSelection();
          this.duplicate = undefined;
          this.list = restored;
          // The committed generation invalidates old links independently of cleanup.
          const replaced = new Set([...previous, ...restored].map(({ id }) => id));
          const cleanup = await Promise.allSettled([...replaced].map((id) => forgetFileLink(id)));
          return cleanup.some(({ status }) => status === 'rejected');
        });
        await goto(resolve('/'));
        this.noticeKey = cleanupFailed ? 'restoredWithCleanupFailure' : 'restored';
      });
    } finally {
      this.restoring = false;
      void this.drainLaunches();
    }
  }

  async save(as = false) {
    const current = this.current;
    if (!current || this.savingFile || this.status !== 'ready') return;
    if (this.restoring) throw new Error(this.messages.restorePending);
    if (this.writing) throw new Error(this.messages.editPending);
    const generation = this.linkGeneration;
    const request = this.requestId;
    const existing = as || !generation ? undefined : this.link?.handle;
    const locale = this.getLocale();
    const remember = async (link: FileLink) => {
      await rememberFileLink(current.project.id, generation, link);
      if (request === this.requestId) this.link = link;
    };
    this.savingFile = true;
    try {
      // Keep the lease until an in-place write finishes so another tab cannot restore during it.
      const writtenInPlace = existing && await this.connection.run(async (api) => {
        if (generation !== await api.fileLinkGeneration()) return false;
        await remember(await writeProjectFile(current, existing, locale));
        return true;
      });
      if (!writtenInPlace) {
        const link = await writeProjectFile(current, undefined, locale);
        // The picker need not block handoff, but only the same workspace generation may remember its result.
        await this.connection.run(async (api) => {
          if (generation && generation === await api.fileLinkGeneration()) await remember(link);
        });
      }
      this.noticeKey = 'saved';
    } finally {
      this.savingFile = false;
    }
  }

  open(file: FileWithHandle) {
    return this.changeWorkspace(async () => this.prepareImport({
      snapshot: await readProjectFile(file, this.getLocale()), handle: file.handle, fromFile: true
    }));
  }

  queueLaunch(file: FileWithHandle) {
    this.launches.push(file);
    void this.drainLaunches();
  }

  private async drainLaunches() {
    if (this.processingLaunches) return;
    this.processingLaunches = true;
    try {
      while (this.launches.length && this.status === 'ready' && !this.duplicate && !this.restoring) {
        await this.open(this.launches.shift()!).catch((error: unknown) => this.report(error));
      }
    } finally {
      this.processingLaunches = false;
    }
  }

  import(snapshot: StpaFile) {
    return this.changeWorkspace(() => this.prepareImport({ snapshot, fromFile: false }));
  }

  private async prepareImport(incoming: IncomingProject) {
    const existing = await this.connection.run((api) => api.list());
    const target = existing.find(({ id }) => id === incoming.snapshot.project.id);
    if (target) {
      this.duplicate = { ...incoming, target, targetChanged: false };
      return;
    }
    await this.finishImport(incoming, 'new');
  }

  async resolveDuplicate(mode: 'overwrite' | 'copy' | 'cancel') {
    const duplicate = this.duplicate;
    await this.changeWorkspace(async () => {
      if (!duplicate || this.duplicate !== duplicate) return;
      if (mode === 'overwrite') {
        if (!duplicate.target) return;
        const result = await this.finishImport(duplicate, { overwrite: duplicate.target });
        if (result.status === 'changed') {
          this.duplicate = { ...duplicate, target: result.target, targetChanged: true };
          return;
        }
      } else if (mode === 'copy') {
        await this.finishImport(duplicate, mode);
      }
      this.duplicate = undefined;
    });
    await this.drainLaunches();
  }

  private async finishImport({ snapshot, handle, fromFile }: IncomingProject, mode: ImportMode) {
    const result = await this.connection.run(async (api) => {
      const imported = await api.importProject(snapshot, mode, this.messages.copySuffix);
      if (imported.status === 'changed') return imported;
      const { id, updated_at } = imported.project;
      if (mode !== 'copy' && fromFile) {
        await rememberFileLink(id, await api.fileLinkGeneration(), { handle, savedRevision: updated_at });
      } else if (typeof mode === 'object') await forgetFileLink(id).catch(() => undefined);
      return imported;
    });
    if (result.status === 'changed') return result;
    const record = result.project;
    if (this.current?.project.id === record.id) {
      this.clearSelection();
      await this.select(record.id);
    }
    await this.refresh();
    await goto(projectPath(record.id));
    this.noticeKey = mode === 'copy' ? 'copied' : 'opened';
    return result;
  }
}

export function provideWorkspace(getLocale?: () => Locale) {
  return setContext(contextKey, new Workspace(getLocale));
}
export function useWorkspace() {
  return getContext<Workspace>(contextKey);
}
