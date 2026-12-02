import { expect, test, vi } from 'vitest';
import { forgetFileLink, writeProjectFile } from '../src/lib/domain/file-io';
import { Workspace } from '../src/lib/workspace.svelte';
import { sampleProject } from './test-data';

vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock('../src/lib/domain/file-io', () => ({
  forgetFileLink: vi.fn().mockResolvedValue(undefined),
  writeProjectFile: vi.fn(),
  rememberFileLink: vi.fn().mockResolvedValue(undefined)
}));

function workspaceFixture() {
  const workspace = new Workspace();
  const { file } = sampleProject();
  const api = {
    save: vi.fn().mockResolvedValue(file.project),
    list: vi.fn().mockResolvedValue([file.project]),
    restore: vi.fn().mockResolvedValue(undefined)
  };
  workspace.status = 'ready';
  workspace.current = file;
  workspace.list = [file.project];
  workspace.link = { savedRevision: file.project.updated_at };
  workspace.connection = {
    run: async (operation: (remote: typeof api) => Promise<unknown>) => operation(api)
  } as unknown as typeof workspace.connection;
  vi.mocked(forgetFileLink).mockClear();
  return { workspace, api, file };
}

test('runs restore after pending edits and prevents new writes while restoring', async () => {
  const { workspace, api, file } = workspaceFixture();
  const edit = Promise.withResolvers<typeof file.project>();
  api.save.mockReturnValueOnce(edit.promise);
  const save = workspace.edit((snapshot) => { snapshot.project.name = 'Pending edit'; });
  const restore = workspace.restore(new Uint8Array());
  await expect(workspace.edit(() => {})).rejects.toThrow('Wait for the workspace restore to finish.');
  await expect(workspace.save()).rejects.toThrow('Wait for the workspace restore to finish.');
  expect(api.restore).not.toHaveBeenCalled();

  const replaced = sampleProject().file.project;
  const added = sampleProject().file.project;
  api.list.mockResolvedValueOnce([file.project, replaced]).mockResolvedValueOnce([file.project, added]);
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
  const { workspace, api, file } = workspaceFixture();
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
