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

  async create(input: ProjectInput) {
    const time = new Date().toISOString();
    const record = await this.connection.run((api) =>
      api.create({ ...input, id: uuidv7(), created_at: time, updated_at: time }));
    await this.refresh();
    await goto(projectPath(record.id));
  }

  async remove(id: string) {
    await this.connection.run((api) => api.remove(id));
    await forgetFileLink(id);
    if (this.current?.project.id === id) {
      this.clearSelection();
      await goto(resolve('/'));
    }
    await this.refresh();
  }

  edit(transform: (snapshot: StpaFile) => void, id = this.current?.project.id) {
    const pending = this.editQueue.then(async () => {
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
    this.editQueue = pending.catch(() => undefined);
    return pending;
  }

  async save(as = false) {
    const current = this.current;
    if (!current || this.savingFile || this.status !== 'ready') return;
    if (this.writing) throw new Error('The latest edit is still being saved locally. Try again in a moment.');
    this.savingFile = true;
    try {
      const link = await writeProjectFile(current, as ? undefined : this.link?.handle);
      if (this.current?.project.id === current.project.id) this.link = link;
      await rememberFileLink(current.project.id, link);
      this.notice = 'Project file saved.';
    } finally {
      this.savingFile = false;
    }
  }

  async open(file: FileWithHandle) {
    const snapshot = await readProjectFile(file);
    await this.import(snapshot, file.handle, true);
  }

  queueLaunch(file: FileWithHandle) {
    this.launches.push(file);
    void this.drainLaunches();
  }

  private async drainLaunches() {
    if (this.processingLaunches) return;
    this.processingLaunches = true;
    try {
      while (this.launches.length && this.status === 'ready' && !this.duplicate) {
        await this.open(this.launches.shift()!).catch((error: unknown) => this.report(error));
      }
    } finally {
      this.processingLaunches = false;
    }
  }

  async import(snapshot: StpaFile, handle?: FileSystemFileHandle, fromFile = false) {
    const existing = await this.connection.run((api) => api.list());
    if (existing.some((item) => item.id === snapshot.project.id)) {
      this.duplicate = { snapshot, handle, fromFile };
      return;
    }
    await this.finishImport({ snapshot, handle, fromFile }, 'new');
  }

  async resolveDuplicate(mode: 'overwrite' | 'copy' | 'cancel') {
    if (!this.duplicate) return;
    if (mode !== 'cancel') await this.finishImport(this.duplicate, mode);
    this.duplicate = undefined;
    await this.drainLaunches();
  }

  private async finishImport({ snapshot, handle, fromFile }: Duplicate, mode: 'new' | 'overwrite' | 'copy') {
    const record = await this.connection.run((api) => api.importProject(snapshot, mode));
    if (mode !== 'copy' && fromFile) await rememberFileLink(record.id, { handle, savedRevision: record.updated_at });
    else if (mode === 'overwrite') await forgetFileLink(record.id);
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
