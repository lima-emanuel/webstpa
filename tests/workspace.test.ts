import { expect, test, vi } from 'vitest';
import { forgetFileLink, getFileLink, writeProjectFile } from '../src/lib/domain/file-io';
import { Workspace } from '../src/lib/workspace.svelte';
import type { WorkerApi } from '../src/lib/db/worker';
import { sampleProject } from './test-data';

vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock(import('../src/lib/domain/file-io'), async (importOriginal) => ({
  ...await importOriginal(),
  forgetFileLink: vi.fn().mockResolvedValue(undefined),
  getFileLink: vi.fn(),
  writeProjectFile: vi.fn(),
  rememberFileLink: vi.fn().mockResolvedValue(undefined)
}));

async function workspaceFixture() {
  const workspace = new Workspace();
  const { file } = sampleProject();
  const api = {
    save: vi.fn().mockResolvedValue(file.project),
    list: vi.fn().mockResolvedValue([file.project]),
    restore: vi.fn().mockResolvedValue([file.project]),
    get: vi.fn().mockResolvedValue(file),
    fileLinkGeneration: vi.fn().mockResolvedValue('test-generation'),
    importProject: vi.fn<WorkerApi['importProject']>()
  };
  workspace.status = 'ready';
  workspace.list = [file.project];
  workspace.connection = {
    run: async (operation: (remote: typeof api) => Promise<unknown>) => operation(api)
  } as unknown as typeof workspace.connection;
  vi.mocked(forgetFileLink).mockClear();
  vi.mocked(getFileLink).mockResolvedValueOnce({ savedRevision: file.project.updated_at });
  await workspace.select(file.project.id);
  return { workspace, api, file };
}

test('runs restore after pending edits and prevents new writes while restoring', async () => {
  const { workspace, api, file } = await workspaceFixture();
  const edit = Promise.withResolvers<typeof file.project>();
  api.save.mockReturnValueOnce(edit.promise);
  const save = workspace.edit((snapshot) => { snapshot.project.name = 'Pending edit'; });
  const restore = workspace.restore(new Uint8Array());
  await expect(workspace.edit(() => {})).rejects.toThrow('Wait for the workspace restore to finish.');
  await expect(workspace.save()).rejects.toThrow('Wait for the workspace restore to finish.');
  expect(api.restore).not.toHaveBeenCalled();

  const replaced = sampleProject().file.project;
  const added = sampleProject().file.project;
  api.list.mockResolvedValueOnce([file.project, replaced]);
  api.restore.mockResolvedValueOnce([file.project, added]);
  edit.resolve(file.project);
  await Promise.all([save, restore]);
  expect(api.restore).toHaveBeenCalledOnce();
  expect(forgetFileLink).toHaveBeenCalledWith(file.project.id);
  expect(forgetFileLink).toHaveBeenCalledWith(replaced.id);
  expect(forgetFileLink).toHaveBeenCalledWith(added.id);
  expect(workspace.current).toBeUndefined();
  expect(workspace.link).toBeUndefined();
  expect(workspace.list).toEqual([file.project, added]);
  expect(workspace.restoring).toBe(false);
});

test('a file save blocks restore, and a rejected backup preserves selection and file links', async () => {
  const { workspace, api, file } = await workspaceFixture();
  const saved = Promise.withResolvers<{ savedRevision: string }>();
  vi.mocked(writeProjectFile).mockReturnValueOnce(saved.promise);
  const pending = workspace.save();
  await expect(workspace.restore(new Uint8Array())).rejects.toThrow('Wait for the current file operation to finish.');
  expect(api.restore).not.toHaveBeenCalled();
  saved.resolve({ savedRevision: file.project.updated_at });
  await pending;

  api.restore.mockRejectedValueOnce(new Error('Invalid backup'));
  await expect(workspace.restore(new Uint8Array())).rejects.toThrow('Invalid backup');
  expect(forgetFileLink).not.toHaveBeenCalled();
  expect(workspace.current).toBe(file);
  expect(workspace.link).toEqual({ savedRevision: file.project.updated_at });
  expect(workspace.restoring).toBe(false);
});

test('save does not reuse a selected handle when the worker generation no longer matches', async () => {
  const { workspace, api, file } = await workspaceFixture();
  workspace.link = { handle: {} as FileSystemFileHandle, savedRevision: file.project.updated_at };
  api.fileLinkGeneration.mockResolvedValue('different-generation');
  vi.mocked(writeProjectFile).mockClear();
  vi.mocked(writeProjectFile).mockResolvedValueOnce({ savedRevision: file.project.updated_at });

  await workspace.save();
  expect(writeProjectFile).toHaveBeenCalledExactlyOnceWith(file, undefined, 'en');
});

test('an in-place save cannot start after the workspace starts handing off', async () => {
  const { workspace, file } = await workspaceFixture();
  workspace.link = { handle: {} as FileSystemFileHandle, savedRevision: file.project.updated_at };
  vi.spyOn(workspace.connection, 'run').mockRejectedValueOnce(new Error('This tab does not own the local workspace.'));
  vi.mocked(writeProjectFile).mockClear();

  await expect(workspace.save()).rejects.toThrow('This tab does not own the local workspace.');
  expect(writeProjectFile).not.toHaveBeenCalled();
});

test('localizes workspace notices, worker errors, and rejected operations', async () => {
  let locale: 'pt-BR' | 'en' = 'pt-BR';
  const { file, workspace: fixture } = await workspaceFixture();
  const workspace = new Workspace(() => locale);
  workspace.status = 'ready';
  workspace.connection = fixture.connection;
  await workspace.select(file.project.id);
  vi.mocked(writeProjectFile).mockResolvedValueOnce({ savedRevision: file.project.updated_at });

  await workspace.save();
  expect(workspace.notice).toBe('Arquivo do projeto salvo.');
  expect(writeProjectFile).toHaveBeenLastCalledWith(file, undefined, 'pt-BR');
  workspace.report(new Error('This tab does not own the local workspace.'));
  expect(workspace.error).toBe('Esta aba não tem acesso exclusivo à área de trabalho local.');
  await expect(workspace.edit(() => {}, '')).rejects.toThrow('Abra um projeto primeiro.');

  locale = 'en';
  expect(workspace.notice).toBe('Project file saved.');
  expect(workspace.error).toBe('This tab does not own the local workspace.');
});

test('refreshes a changed duplicate target without accepting queued confirmations', async () => {
  const { workspace, api, file } = await workspaceFixture();
  const incoming = structuredClone(file);
  incoming.project.name = 'Incoming';
  const updated = { ...file.project, name: 'Updated local project', updated_at: '2026-12-17T12:00:00Z' };
  api.importProject
    .mockResolvedValueOnce({ status: 'changed', target: updated })
    .mockResolvedValueOnce({ status: 'imported', project: incoming.project });
  await workspace.import(incoming);
  expect(workspace.duplicate?.target).toEqual(file.project);

  await Promise.all([workspace.resolveDuplicate('overwrite'), workspace.resolveDuplicate('overwrite')]);
  expect(api.importProject).toHaveBeenCalledExactlyOnceWith(incoming, { overwrite: file.project }, ' (copy)');
  expect(workspace.duplicate).toMatchObject({ snapshot: incoming, target: updated, targetChanged: true });

  await workspace.resolveDuplicate('overwrite');
  expect(api.importProject).toHaveBeenLastCalledWith(incoming, { overwrite: updated }, ' (copy)');
  expect(workspace.duplicate).toBeUndefined();
});
