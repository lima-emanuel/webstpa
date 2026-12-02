import { getContext, setContext } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { uuidv7 } from 'uuidv7';
import { WorkspaceConnection, type WorkspaceStatus } from './db/client';
import { forgetFileLink, getFileLink, isCanceled, readProjectFile, rememberFileLink, workspaceScope, writeProjectFile, type FileLink } from './domain/file-io';
import { type Project, type StpaFile } from './domain/stpa-schema';
import type { FileWithHandle } from 'browser-fs-access';

type ProjectInput = { name: string; description: string };
type Duplicate = { snapshot: StpaFile; handle?: FileSystemFileHandle; fromFile: boolean };
const contextKey = Symbol('WebSTPA workspace');

export function projectPath(id: string) {
  return resolve('/projects/[id]/step1', { id });
}

export class Workspace {
  status = $state<WorkspaceStatus>('starting');
  storageMessage = $state('');
  error = $state('');
  notice = $state('');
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
  private launches: FileWithHandle[] = [];
  private processingLaunches = false;

  dirty = $derived(Boolean(this.current && this.current.project.updated_at !== this.link?.savedRevision));

  start() {
    this.connection = new WorkspaceConnection(workspaceScope(), (status, message) => {
      this.status = status;
      this.storageMessage = message ?? '';
      if (status === 'ready') {
        this.run(() => this.refresh());
        void this.drainLaunches();
      } else if (status === 'moved') {
        this.requestId++;
        this.current = undefined;
        this.link = undefined;
      }
    });
    void this.connection.connect();
    return () => this.connection.dispose();
  }

  run(operation: () => Promise<unknown>) {
    this.error = '';
    void operation().catch((error: unknown) => this.report(error));
  }
  report(error: unknown) {
    if (!isCanceled(error)) this.error = error instanceof Error ? error.message : String(error);
  }

  async refresh() {
    this.list = await this.connection.run((api) => api.list());
  }

  async select(id: string) {
    if (this.current?.project.id === id) return;
    const request = ++this.requestId;
    this.current = undefined;
    this.link = undefined;
    const [snapshot, link] = await Promise.all([this.connection.run((api) => api.get(id)), getFileLink(id)]);
    if (request !== this.requestId) return;
    this.current = snapshot;
    this.link = link;
  }

  clearSelection() {
    this.requestId++;
    this.current = undefined;
    this.link = undefined;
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
        await forgetFileLink(id);
      });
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
    if (this.restoring) return Promise.reject(new Error('Wait for the workspace restore to finish.'));
    return this.enqueue(operation);
  }

  edit(transform: (snapshot: StpaFile) => void, id = this.current?.project.id) {
    return this.changeWorkspace(async () => {
      if (!id) throw new Error('Open a project first.');
      const active = this.current?.project.id === id ? this.current : await this.connection.run((api) => api.get(id));
      if (!active) throw new Error('Project not found.');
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
    if (this.restoring || this.savingFile) throw new Error('Wait for the current file operation to finish.');
    this.restoring = true;
    try {
      await this.enqueue(async () => {
        await this.connection.run(async (api) => {
          const previous = await api.list();
          await api.restore(bytes);
          const restored = await api.list();
          // A backup replaces even projects whose ID and revision have not changed.
          const replaced = new Set([...previous, ...restored].map(({ id }) => id));
          await Promise.all([...replaced].map((id) => forgetFileLink(id)));
          this.clearSelection();
          this.duplicate = undefined;
          this.list = restored;
        });
        await goto(resolve('/'));
      });
    } finally {
      this.restoring = false;
      void this.drainLaunches();
    }
  }

  async save(as = false) {
    const current = this.current;
    if (!current || this.savingFile || this.status !== 'ready') return;
    if (this.restoring) throw new Error('Wait for the workspace restore to finish.');
    if (this.writing) throw new Error('The latest edit is still being saved locally. Try again in a moment.');
    this.savingFile = true;
    try {
      const link = await writeProjectFile(current, as ? undefined : this.link?.handle);
      // Persist the link only while this tab still owns the workspace.
      await this.connection.run(() => rememberFileLink(current.project.id, link));
      if (this.current?.project.id === current.project.id) this.link = link;
      this.notice = 'Project file saved.';
    } finally {
      this.savingFile = false;
    }
  }

  open(file: FileWithHandle) {
    return this.changeWorkspace(async () => this.prepareImport({
      snapshot: await readProjectFile(file), handle: file.handle, fromFile: true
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

  private async prepareImport(incoming: Duplicate) {
    const existing = await this.connection.run((api) => api.list());
    if (existing.some((item) => item.id === incoming.snapshot.project.id)) {
      this.duplicate = incoming;
      return;
    }
    await this.finishImport(incoming, 'new');
  }

  async resolveDuplicate(mode: 'overwrite' | 'copy' | 'cancel') {
    await this.changeWorkspace(async () => {
      if (!this.duplicate) return;
      if (mode !== 'cancel') await this.finishImport(this.duplicate, mode);
      this.duplicate = undefined;
    });
    await this.drainLaunches();
  }

  private async finishImport({ snapshot, handle, fromFile }: Duplicate, mode: 'new' | 'overwrite' | 'copy') {
    const record = await this.connection.run(async (api) => {
      const imported = await api.importProject(snapshot, mode);
      if (mode !== 'copy' && fromFile) await rememberFileLink(imported.id, { handle, savedRevision: imported.updated_at });
      else if (mode === 'overwrite') await forgetFileLink(imported.id);
      return imported;
    });
    if (this.current?.project.id === record.id) {
      this.clearSelection();
      await this.select(record.id);
    }
    await this.refresh();
    await goto(projectPath(record.id));
    this.notice = mode === 'copy' ? 'Project imported as a copy.' : 'Project opened.';
  }
}

export function provideWorkspace() {
  return setContext(contextKey, new Workspace());
}
export function useWorkspace() {
  return getContext<Workspace>(contextKey);
}
