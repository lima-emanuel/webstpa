import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { test } from './fixtures';
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { sampleProject } from '../test-data';

const body = (page: Page) => page.getByRole('main');
const navigation = (page: Page) => page.getByRole('navigation', { name: 'Analysis modules' });
const dialog = (page: Page) => page.getByRole('dialog');

async function ready(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New Project' })).toBeVisible();
}
async function create(page: Page, name: string) {
  await page.getByRole('button', { name: 'New Project' }).click();
  await dialog(page).getByLabel('Project name').fill(name);
  await dialog(page).getByRole('button', { name: 'Create Project' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}
async function addLoss(page: Page, text: string) {
  await page.getByRole('button', { name: 'Add Loss', exact: true }).click();
  await dialog(page).getByLabel('Description').fill(text);
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText(text, { exact: true })).toBeVisible();
}
async function download(page: Page, button: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const path = await file.path();
  expect(path).toBeTruthy();
  return { buffer: await readFile(path!), name: file.suggestedFilename() };
}
async function fileFallback(context: BrowserContext) {
  await context.addInitScript(() => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
    Reflect.deleteProperty(window, 'showOpenFilePicker');
    // Gecko cancels a suppressed OS picker before Playwright can set its files.
    // Keep the real fallback input/change handler, and replace only that OS boundary.
    Object.defineProperty(HTMLInputElement.prototype, 'showPicker', {
      configurable: true,
      value(this: HTMLInputElement) { this.dataset.testPicker = 'open'; }
    });
  });
}
async function upload(page: Page, button: Locator, file: { buffer: Buffer; name: string }, mimeType = 'application/json') {
  await button.click();
  await page.locator('input[data-test-picker="open"]').setInputFiles({ ...file, mimeType });
}
async function dropProject(page: Page, name: string, text: string) {
  await page.evaluate(({ name, text }) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([text], name, { type: 'application/json' }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
  }, { name, text });
}

test('auto-saves a project and routed edits across hard reloads', async ({ page }) => {
  await ready(page);
  await create(page, 'Durable workspace');
  await addLoss(page, 'Loss of cooperative operation.');
  const url = page.url();
  expect(new URL(url).hash).toMatch(/^#\/projects\/[^/]+\/step1$/);
  expect(new URL(url).pathname.replace(/\/$/, '')).toBe(process.env.BASE_PATH ?? '');
  await page.reload();
  await expect(body(page).getByText('Loss of cooperative operation.')).toBeVisible();
  await expect(page.getByText('Not saved to file')).toBeVisible();
  await navigation(page).getByRole('link', { name: 'Traceability' }).click();
  await expect(page.getByRole('cell', { name: 'L-1' })).toBeVisible();
});

test('hands off and resumes between tabs without losing a committed edit', async ({ page, context }) => {
  await ready(page);
  await create(page, 'Tab handoff');
  await addLoss(page, 'Preserved before takeover.');
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('heading', { name: 'WebSTPA is active in another tab' })).toBeVisible();
  await other.getByRole('button', { name: 'Take Over' }).click();
  await expect(other.getByText('Preserved before takeover.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Session moved to another tab' })).toBeVisible();
  await addLoss(other, 'Preserved after takeover.');
  await page.getByRole('button', { name: 'Resume Here' }).click();
  await expect(page.getByText('Preserved after takeover.')).toBeVisible();
});

test('round-trips project files across profiles and handles copy and overwrite', async ({ newProfile, page, context }) => {
  await fileFallback(context);
  await ready(page);
  await create(page, 'Portable analysis');
  await addLoss(page, 'Origin loss description.');
  const exported = await download(page, page.getByRole('button', { name: 'Save As', exact: true }));
  const original = JSON.parse(exported.buffer.toString());
  expect(original.tables.losses).toHaveLength(1);
  await expect(page.getByText('File up to date')).toBeVisible();

  const second = await newProfile();
  try {
    await fileFallback(second);
    const target = await second.newPage();
    await target.goto(page.url().split('#')[0]);
    const open = target.getByRole('button', { name: 'Open project', exact: true });
    await expect(open).toBeEnabled();
    await upload(target, open, exported);
    await expect(target.getByText('Origin loss description.')).toBeVisible();
    await target.getByRole('link', { name: 'Projects', exact: true }).click();
    await create(target, 'Another selected project');
    const selected = target.url();
    const incoming = structuredClone(original);
    incoming.project.name = 'Renamed portable analysis';
    incoming.project.updated_at = '2025-03-06T12:34:56.789Z';
    const renamed = { ...exported, buffer: Buffer.from(JSON.stringify(incoming)) };

    await target.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
    await upload(target, target.getByRole('button', { name: 'Abrir projeto', exact: true }), renamed);
    await expect(dialog(target).getByText('Projeto local a substituir')).toBeVisible();
    await expect(dialog(target).getByText('Projeto a importar')).toBeVisible();
    await expect(dialog(target).getByText('Portable analysis', { exact: true })).toBeVisible();
    await expect(dialog(target).getByText('Renamed portable analysis', { exact: true })).toBeVisible();
    await expect(dialog(target).getByText(original.project.id, { exact: true })).toBeVisible();
    await dialog(target).getByRole('button', { name: 'Cancelar' }).click();
    await expect(target).toHaveURL(selected);
    await target.getByRole('combobox', { name: 'Idioma' }).selectOption('en');

    await upload(target, open, renamed);
    await expect(dialog(target).getByText('Local project to replace')).toBeVisible();
    await expect(dialog(target).getByText('Incoming project', { exact: true })).toBeVisible();
    await expect(dialog(target).getByText('Portable analysis', { exact: true })).toBeVisible();
    await expect(dialog(target).getByText('Renamed portable analysis', { exact: true })).toBeVisible();
    await expect(dialog(target).getByText(original.project.id, { exact: true })).toBeVisible();
    await expect(dialog(target).getByText(original.project.updated_at, { exact: true })).toBeVisible();
    await expect(dialog(target).getByText(incoming.project.updated_at, { exact: true })).toBeVisible();
    await dialog(target).getByRole('button', { name: 'Import as a Copy' }).click();
    await expect(target.getByRole('heading', { name: 'Renamed portable analysis (copy)' })).toBeVisible();
    expect(new URL(target.url()).hash.split('/')[2]).not.toBe(original.project.id);
    await upload(target, open, renamed);
    await expect(dialog(target).getByText('Portable analysis', { exact: true })).toBeVisible();
    await dialog(target).getByRole('button', { name: 'Overwrite Existing Project' }).click();
    await expect(target.getByRole('heading', { name: 'Renamed portable analysis', exact: true })).toBeVisible();
    expect(new URL(target.url()).hash.split('/')[2]).toBe(original.project.id);
    await target.getByRole('link', { name: 'Projects', exact: true }).click();
    await expect(target.getByRole('link', { name: 'Renamed portable analysis (copy)', exact: true })).toBeVisible();
    await target.getByRole('link', { name: 'Another selected project', exact: true }).click();
    await expect(target).toHaveURL(selected);
  } finally { await second.close(); }
});

test('exports and atomically restores a SQLite workspace backup', async ({ page, context }) => {
  await fileFallback(context);
  await ready(page);
  await create(page, 'Workspace backup test');
  await addLoss(page, 'Backup checkpoint.');
  await download(page, page.getByRole('button', { name: 'Save As', exact: true }));
  await expect(page.getByText('File up to date')).toBeVisible();
  const keptId = new URL(page.url()).hash.split('/')[2];
  await page.getByRole('button', { name: 'Workspace backup', exact: true }).click();
  const backup = await download(page, dialog(page).getByRole('button', { name: 'Download SQLite Backup' }));
  expect(backup.buffer.subarray(0, 15).toString()).toBe('SQLite format 3');
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await create(page, 'Not in the backup');
  await download(page, page.getByRole('button', { name: 'Save As', exact: true }));
  await expect(page.getByText('File up to date')).toBeVisible();
  const removedId = new URL(page.url()).hash.split('/')[2];
  await page.getByRole('button', { name: 'Workspace backup', exact: true }).click();
  const corrupt = { name: 'corrupt.sqlite', buffer: Buffer.alloc(128) };
  await upload(page, dialog(page).getByRole('button', { name: 'Choose Backup' }), corrupt, 'application/vnd.sqlite3');
  await dialog(page).getByRole('button', { name: 'Replace Workspace' }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('This file is not a SQLite workspace backup.');
  await expect(page.getByText('File up to date')).toBeVisible();
  await upload(page, dialog(page).getByRole('button', { name: 'Choose Backup' }), backup, 'application/vnd.sqlite3');
  await dialog(page).getByRole('button', { name: 'Replace Workspace' }).click();
  await expect(page.getByRole('link', { name: 'Workspace backup test' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Not in the backup' })).toHaveCount(0);
  const keys = await page.evaluate(() => new Promise<IDBValidKey[]>((resolve, reject) => {
    const request = indexedDB.open('keyval-store');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const store = request.result.transaction('keyval').objectStore('keyval');
      const list = store.getAllKeys();
      list.onsuccess = () => { request.result.close(); resolve(list.result); };
      list.onerror = () => { request.result.close(); reject(list.error); };
    };
  }));
  expect(keys.filter((key) => String(key).endsWith(keptId) || String(key).endsWith(removedId))).toEqual([]);
  await page.getByRole('link', { name: 'Workspace backup test' }).click();
  await expect(body(page).getByText('Backup checkpoint.')).toBeVisible();
  await expect(page.getByText('Not saved to file')).toBeVisible();
});

test('loads examples, edits STPA, STRIDE and conflicts, and exports all reports offline', async ({ page, context, browserName, baseURL }) => {
  await fileFallback(context);
  const versionUrl = new URL('_app/version.json', baseURL);
  const offlineVersionError = `/${versionUrl.host}${versionUrl.pathname} due to access control checks.`;
  const errors: string[] = [];
  let offline = false;
  page.on('pageerror', (error) => {
    // WebKit reports SvelteKit's handled deployment check as a page error when offline.
    if (offline && browserName === 'webkit' && error.message === offlineVersionError) return;
    errors.push(error.message);
  });

  const controllerState = () => page.evaluate(() => navigator.serviceWorker.controller?.state);
  await ready(page);
  // Workbox claims the first page; reloading online could leave SQLite starting when we disconnect.
  await expect.poll(controllerState).toBe('activated');
  await context.setOffline(true);
  offline = true;
  await page.reload();
  await expect.poll(controllerState).toBe('activated');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Project' })).toBeVisible();

  await page.getByRole('button', { name: 'User Guide', exact: true }).click();
  await page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
  await expect(page.getByText('Para que serve o WebSTPA?')).toBeVisible();
  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
  await page.getByRole('button', { name: /Small Satellite System/ }).click();
  await expect(page.getByRole('heading', { name: 'Small Satellite System', exact: true })).toBeVisible();
  await addLoss(page, 'Offline loss entry.');
  await navigation(page).getByRole('link', { name: '2. Control Structure' }).click();
  await expect(page.getByRole('heading', { name: 'Control Structure', exact: true })).toBeVisible();
  await expect(page.locator('.svelte-flow__node').first()).toBeVisible();
  await navigation(page).getByRole('link', { name: '3. Unsafe Actions' }).click();
  await expect(page.getByRole('region', { name: 'Unsafe control action context matrix' }).getByRole('button').first()).toBeVisible();
  await navigation(page).getByRole('link', { name: 'STRIDE', exact: true }).click();
  await page.getByRole('button', { name: 'Show Threat Templates' }).click();
  await page.getByRole('button', { name: 'Use Template' }).first().click();
  await dialog(page).getByLabel('Title', { exact: true }).fill('Offline defensive requirement');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Offline defensive requirement', { exact: true })).toBeVisible();

  await navigation(page).getByRole('link', { name: 'Resources & Conflicts' }).click();
  await expect(page.getByRole('heading', { name: 'Resources & Conflicts' })).toBeVisible();
  for (const requirement of ['Offline constraint A', 'Offline constraint B']) {
    await page.getByRole('button', { name: 'Add Consolidated Requirement' }).click();
    await dialog(page).getByLabel('Consolidated requirement').fill(requirement);
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(body(page).getByText(requirement, { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Record Interaction' }).click();
  await dialog(page).getByLabel('Rationale').fill('Offline conflict rationale');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Offline conflict rationale')).toBeVisible();
  const project = await download(page, page.getByRole('button', { name: 'Save As', exact: true }));
  expect(JSON.parse(project.buffer.toString()).tables.requirement_interactions).toHaveLength(1);

  await navigation(page).getByRole('link', { name: 'Reports', exact: true }).click();
  for (const report of ['stpa', 'stride', 'performance']) {
    await page.getByLabel('Report type').selectOption(report);
    const result = await download(page, page.getByRole('button', { name: 'Download PDF' }));
    expect(result.buffer.subarray(0, 5).toString()).toBe('%PDF-');
    expect(result.buffer.length).toBeGreaterThan(3000);
  }
  expect(errors).toEqual([]);
});

test('reuses an IndexedDB-linked file handle after reload in Chromium', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Chromium supports native File System Access file handles.');
  await context.addInitScript(() => {
    let selections = 0;
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => {
        selections++;
        const opfs = await navigator.storage.getDirectory();
        return opfs.getFileHandle('linked.stpa', { create: true });
      }
    });
    Object.defineProperty(window, 'testSelections', { get: () => selections });
  });
  await ready(page);
  await create(page, 'Linked analysis');
  await page.getByRole('button', { name: 'Save As', exact: true }).click();
  await expect(page.getByText('File up to date')).toBeVisible();
  await page.reload();
  await expect(page.getByText('File up to date')).toBeVisible();
  await addLoss(page, 'Updated the linked file.');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('File up to date')).toBeVisible();
  const selections = await page.evaluate(() => Reflect.get(window, 'testSelections'));
  expect(selections).toBe(0);
  const json = await page.evaluate(async () => {
    const opfs = await navigator.storage.getDirectory();
    const handle = await opfs.getFileHandle('linked.stpa');
    return JSON.parse(await (await handle.getFile()).text());
  });
  expect(json.tables.losses[0].description).toBe('Updated the linked file.');
});

test('restore requires a fresh file destination even if link cleanup fails', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Chromium supports native File System Access file handles.');
  await context.addInitScript(() => {
    const getHandle = async (name: string) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: ({ suggestedName }: { suggestedName: string }) => getHandle(suggestedName.endsWith('.sqlite')
        ? 'checkpoint.sqlite' : sessionStorage.getItem('testProjectDestination') ?? 'original.stpa')
    });
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      value: async () => [await getHandle('checkpoint.sqlite')]
    });
  });
  const readSavedFile = (filename: string) => page.evaluate(async (name) => {
    const root = await navigator.storage.getDirectory();
    return (await (await root.getFileHandle(name)).getFile()).text();
  }, filename);

  await ready(page);
  await create(page, 'Relink after restore');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('File up to date')).toBeVisible();
  const original = await readSavedFile('original.stpa');
  await page.getByRole('button', { name: 'Workspace backup', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Download SQLite Backup' }).click();
  await expect.poll(() => page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const backup = await root.getFileHandle('checkpoint.sqlite', { create: true });
    return (await backup.getFile()).size;
  })).toBeGreaterThan(100);
  await dialog(page).getByRole('button', { name: 'Choose Backup' }).click();
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => { throw new DOMException('Test cleanup failure', 'InvalidStateError'); };
  });
  await dialog(page).getByRole('button', { name: 'Replace Workspace' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Some old file links could not be removed' })).toBeVisible();

  await page.reload();
  await page.getByRole('link', { name: 'Relink after restore', exact: true }).click();
  await expect(page.getByText('Not saved to file')).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('testProjectDestination', 'replacement.stpa'));
  await addLoss(page, 'Save to the newly chosen destination.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('File up to date')).toBeVisible();
  expect(await readSavedFile('original.stpa')).toBe(original);
  expect(JSON.parse(await readSavedFile('replacement.stpa')).tables.losses[0].description)
    .toBe('Save to the newly chosen destination.');
});

test('models a controller, marks a contradictory context, and adopts a linked scenario', async ({ page }) => {
  await ready(page);
  await create(page, 'Traceable control analysis');
  await addLoss(page, 'Valve unavailable.');
  await page.getByRole('button', { name: 'Add Hazard' }).click();
  await dialog(page).getByLabel('Description').fill('Valve is closed when flow is needed.');
  await dialog(page).getByLabel('L-1 — Valve unavailable.').check();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Valve is closed when flow is needed.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add Constraint' }).click();
  await dialog(page).getByLabel('Description').fill('Maintain flow when requested.');
  await dialog(page).getByLabel('H-1 — Valve is closed when flow is needed.').check();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Maintain flow when requested.', { exact: true })).toBeVisible();

  await navigation(page).getByRole('link', { name: '2. Control Structure' }).click();
  for (const [name, kind] of [['Flow controller', 'controller'], ['Valve', 'actuator']] as const) {
    await page.getByRole('button', { name: 'Add Component' }).click();
    await dialog(page).getByLabel('Component name').fill(name);
    await dialog(page).getByLabel('Component kind').selectOption(kind);
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.svelte-flow__node').getByText(name, { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Control Actions', exact: true }).click();
  await page.getByRole('button', { name: 'Add Control Action' }).click();
  await dialog(page).getByLabel('Action name').fill('Open valve');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Open valve', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add Link' }).click();
  await dialog(page).getByLabel('Open valve · Flow controller').check();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1);
  await page.getByRole('button', { name: 'Responsibilities', exact: true }).click();
  await page.getByRole('button', { name: 'Add Responsibility' }).click();
  await dialog(page).getByLabel('Responsibility', { exact: true }).fill('Monitor flow requests.');
  await dialog(page).getByLabel('SSC-1 — Maintain flow when requested.').check();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Monitor flow requests.')).toBeVisible();

  await navigation(page).getByRole('link', { name: '3. Unsafe Actions' }).click();
  await page.getByText('Manage variables and values', { exact: true }).click();
  await page.getByRole('button', { name: 'Add Process Variable' }).click();
  await dialog(page).getByLabel('Variable name').fill('Demand');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  for (const option of ['Low', 'High']) {
    await page.getByRole('button', { name: 'Add Value' }).click();
    await dialog(page).getByLabel('Value', { exact: true }).fill(option);
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(body(page).getByText(option, { exact: true }).last()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Add Rule' }).click();
  await dialog(page).getByLabel('UCA type').selectOption('not_provided');
  await dialog(page).getByLabel('H-1 — Valve is closed when flow is needed.').check();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('SC-1', { exact: true })).toBeVisible();
  const matrix = page.getByRole('region', { name: 'Unsafe control action context matrix' });
  await matrix.getByRole('button', { name: /^not provided, row 1:/ }).click();
  await dialog(page).getByLabel('Mark cell as').selectOption('0');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(matrix.getByRole('button', { name: /^not provided, row 1, contradiction:/ })).toBeVisible();

  await page.getByRole('button', { name: 'Add Process Variable' }).click();
  await dialog(page).getByLabel('Variable name').fill('Operating mode');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Add Value' }).click();
  await dialog(page).getByLabel('Value', { exact: true }).fill('Normal');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('The context variables changed.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Re-scope NH-1' }).click();
  await expect(dialog(page).getByLabel('Demand').locator('option:checked')).toHaveText('Low');
  await dialog(page).getByLabel('Operating mode').selectOption({ label: 'Normal' });
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Re-scope NH-1' })).toHaveCount(0);
  await expect(matrix.getByRole('button', { name: /^not provided, row 1, contradiction:.*NH-1/ })).toBeVisible();
  await page.getByText('Filter context variables', { exact: true }).click();
  const filter = page.getByRole('combobox', { name: 'Demand', exact: true });
  await filter.selectOption({ label: 'High' });
  await page.getByRole('button', { name: 'Demand', exact: true }).click();
  await page.getByRole('listitem').filter({ has: page.getByText('High', { exact: true }) }).getByRole('button', { name: 'Edit' }).click();
  await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Confirm delete' }).click();
  await expect(filter).toHaveValue('');
  await expect(matrix.getByRole('button', { name: /^not provided, row 1, contradiction:.*NH-1/ })).toBeVisible();

  await navigation(page).getByRole('link', { name: '4. Loss Scenarios' }).click();
  await page.getByRole('button', { name: /^Show Generated Scenarios/ }).click();
  const actuatorScenario = page.getByRole('listitem').filter({ hasText: 'The issued action is missing at Valve.' });
  await actuatorScenario.getByRole('button', { name: 'Adopt' }).click();
  await expect(body(page).getByText('R-1', { exact: true })).toBeVisible();
  await navigation(page).getByRole('link', { name: 'Traceability', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'SSC-1' }).filter({ hasText: 'UCA_R-1' }).filter({ hasText: 'Verify that control actions arrive' })).toBeVisible();

  await page.getByRole('button', { name: 'Search requirements' }).click();
  await dialog(page).getByRole('searchbox').fill('control actions arrive');
  await expect(dialog(page).getByRole('link', { name: 'R-1 · Safety' })).toBeVisible();
});

test('rejects invalid uploads and opens projects dropped or launched as .stpa files', async ({ page, context }) => {
  await fileFallback(context);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'launchQueue', {
      configurable: true,
      value: { setConsumer: (consumer: unknown) => Reflect.set(window, 'consumeTestLaunch', consumer) }
    });
  });
  await ready(page);
  await upload(page, page.getByRole('button', { name: 'Open project', exact: true }),
    { name: 'invalid.stpa', buffer: Buffer.from('not valid JSON') });
  await expect(page.getByRole('alert')).toHaveText('This project file does not contain valid JSON. Choose an intact .stpa file.');
  const dropped = sampleProject().file;
  dropped.project.name = 'Dropped analysis';
  await dropProject(page, 'dropped.stpa', JSON.stringify(dropped));
  await expect(page.getByRole('heading', { name: dropped.project.name })).toBeVisible();
  const launched = sampleProject().file;
  launched.project.name = 'Launched analysis';
  await page.evaluate(async (content) => {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle('launched.stpa', { create: true });
    // Simulate the browser delivering a file handle after opening the app.
    Reflect.get(window, 'consumeTestLaunch')({ files: [{
      getFile: async () => {
        const file = await handle.getFile();
        return new File([content], file.name, { type: 'application/json' });
      }
    }] });
  }, JSON.stringify(launched));
  await expect(page.getByRole('heading', { name: launched.project.name })).toBeVisible();
});

test('reuses and detaches STRIDE requirements and identifies all affected links', async ({ page }) => {
  await ready(page);
  await dropProject(page, 'shared.stpa', JSON.stringify(sampleProject().file));
  await navigation(page).getByRole('link', { name: 'STRIDE', exact: true }).click();
  const signal = page.getByLabel('Signal link');
  await signal.selectOption({ label: 'Controller → Actuator' });
  await page.getByRole('button', { name: 'Show Threat Templates' }).click();
  await page.getByRole('button', { name: 'Use Template' }).first().click();
  await dialog(page).getByLabel('Title', { exact: true }).fill('Shared signal integrity');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  const record = page.getByRole('listitem').filter({ has: page.getByText('Shared signal integrity', { exact: true }) });
  await expect(record).toBeVisible();
  await signal.selectOption({ label: 'Controller → Secondary' });
  await page.getByRole('button', { name: 'Reuse Requirement' }).click();
  await dialog(page).getByLabel('Existing requirement').selectOption({ label: 'R_Sec-1 · Shared signal integrity' });
  await dialog(page).getByRole('button', { name: 'Import Requirement' }).click();
  await expect(record.getByText('Imported', { exact: true })).toBeVisible();
  await record.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(dialog(page).getByText(/Edits will also affect: Controller → Actuator/)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await signal.selectOption({ label: 'Controller → Actuator' });
  await record.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(dialog(page).getByText(/Edits and deletion will also affect: Controller → Secondary/)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();

  await navigation(page).getByRole('link', { name: 'Resources & Conflicts' }).click();
  await page.getByRole('button', { name: 'Security Allocations' }).click();
  await page.getByRole('button', { name: 'Allocate', exact: true }).click();
  await dialog(page).getByLabel('Resource allocation requirement').fill('Validate every signal.');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Validate every signal.')).toBeVisible();
  await page.getByRole('button', { name: 'Compare Domains' }).click();
  await page.getByRole('button', { name: 'Edit Requirement' }).click();
  await expect(body(page).getByText(/Edits will also affect: Controller → Actuator; Controller → Secondary/)).toBeVisible();
  await body(page).getByRole('button', { name: 'Cancel' }).click();

  await navigation(page).getByRole('link', { name: 'STRIDE', exact: true }).click();
  await signal.selectOption({ label: 'Controller → Secondary' });
  await record.getByRole('button', { name: 'Detach' }).click();
  await expect(record).toHaveCount(0);
  await signal.selectOption({ label: 'Controller → Actuator' });
  await expect(record).toBeVisible();
  await expect(record.getByText('Imported', { exact: true })).toHaveCount(0);
});

test('uploads, replaces and removes diagram attachments', async ({ page }) => {
  await ready(page);
  await create(page, 'Diagram analysis');
  await navigation(page).getByRole('link', { name: 'Reports', exact: true }).click();
  await page.getByText('Project diagram attachments', { exact: true }).click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQq0gHAAHNAQa/AIrtAAAAAElFTkSuQmCC', 'base64');
  const input = page.getByLabel('Diagram slot 2');
  const image = page.getByRole('img', { name: 'Project diagram attachment 2' });
  for (const name of ['diagram.png', 'replacement.png']) {
    await input.setInputFiles({ name, mimeType: 'image/png', buffer: png });
    await expect(page.getByText(`Attachment 2 · ${name}`)).toBeVisible();
    await expect(image).toHaveJSProperty('naturalWidth', 1);
  }
  await expect(page.getByText('Attachment 2 · diagram.png')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Attachment 2 · replacement.png')).toBeVisible();
  await page.getByText('Project diagram attachments', { exact: true }).click();
  await page.getByRole('button', { name: 'Remove Attachment' }).click();
  await expect(image).toHaveCount(0);
});

test('allocates a business requirement across seven resources and edits its shared text inline', async ({ page }) => {
  await ready(page);
  await dropProject(page, 'business.stpa', JSON.stringify(sampleProject().file));
  await navigation(page).getByRole('link', { name: 'Business', exact: true }).click();
  await page.getByRole('button', { name: 'Add Business Requirement' }).click();
  await dialog(page).getByLabel('Requirement', { exact: true }).fill('Keep operations available.');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(body(page).getByText('Keep operations available.')).toBeVisible();
  await navigation(page).getByRole('link', { name: 'Resources & Conflicts' }).click();
  const resource = page.getByLabel('Shared resource');
  await expect(resource.getByRole('option')).toHaveCount(7);
  await page.getByRole('button', { name: 'Business Allocations' }).click();
  for (const option of await resource.getByRole('option').allTextContents()) {
    await resource.selectOption({ label: option });
    await page.getByRole('button', { name: 'Allocate', exact: true }).click();
    await dialog(page).getByLabel('Resource allocation requirement').fill(`Reserve ${option} capacity.`);
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(body(page).getByText(`Reserve ${option} capacity.`)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Compare Domains' }).click();
  await page.getByRole('button', { name: 'Edit Requirement' }).click();
  await body(page).getByLabel('Requirement', { exact: true }).fill('Maintain availability during updates.');
  await body(page).getByRole('button', { name: 'Save Requirement' }).click();
  await expect(body(page).getByText('Maintain availability during updates.')).toBeVisible();
  await navigation(page).getByRole('link', { name: 'Business', exact: true }).click();
  await expect(body(page).getByText('Maintain availability during updates.')).toBeVisible();
});

test('reports Step 2 sanity gaps and cascades component deletion to links', async ({ page }) => {
  await ready(page);
  await dropProject(page, 'control.stpa', JSON.stringify(sampleProject().file));
  await navigation(page).getByRole('link', { name: '2. Control Structure' }).click();
  await page.getByText('Sanity checker', { exact: true }).click();
  await expect(body(page).getByText('Secondary: no control action defined.')).toBeVisible();
  const component = page.getByRole('listitem').filter({ has: page.getByText('Secondary', { exact: true }) });
  await component.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Confirm delete' }).click();
  await expect(body(page).getByText('Secondary: no control action defined.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Links', exact: true }).click();
  await expect(body(page).getByText('Controller → Secondary')).toHaveCount(0);
  await expect(body(page).getByText('Controller → Actuator')).toBeVisible();
});

test('blocks editing instead of using volatile storage when OPFS is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(StorageManager.prototype, 'getDirectory', { value: undefined, configurable: true });
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Local storage unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Project' })).toHaveCount(0);
});

test('switches language and theme, synchronizes tabs, and persists preferences on mobile', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: 'light' });
  await ready(page);
  const language = page.locator('.locale-select select');
  const theme = page.locator('.theme-toggle');
  const root = page.locator('html');
  const other = await context.newPage();
  await other.goto('./');
  await expect(other.getByRole('heading', { name: 'WebSTPA is active in another tab' })).toBeVisible();

  await language.selectOption({ label: 'Português (BR)' });
  await theme.click();
  await expect(root).toHaveAttribute('lang', 'pt-BR');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 24, 27)');
  await expect(page.locator('.topbar')).toHaveCSS('background-color', 'rgb(19, 34, 39)');
  await expect(page.getByRole('heading', { name: 'Projetos', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Bomba de insulina com smartphone/ })).toBeVisible();
  await expect(other.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(other.locator('.theme-toggle')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  await page.reload();
  await expect(language).toHaveValue('pt-BR');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await language.selectOption({ label: 'English' });
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await theme.click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(other.locator('html')).toHaveAttribute('lang', 'en');
  await expect(other.locator('.theme-toggle')).toHaveAttribute('aria-pressed', 'false');
});

test.describe('browser preference defaults', () => {
  test.use({ locale: 'pt-BR', colorScheme: 'dark' });

  test('sets document preferences before the application JavaScript runs', async ({ page }) => {
    await page.route('**/_app/immutable/entry/*.js', (route) => route.abort());
    await page.goto('./');
    const root = page.locator('html');
    await expect(root).toHaveAttribute('lang', 'pt-BR');
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(root).toHaveCSS('color-scheme', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b191d');
    await expect(page.locator('.topbar')).toHaveCount(0);
  });

  test('uses browser language and follows operating system theme until manually overridden', async ({ page }) => {
    await page.goto('./');
    const root = page.locator('html');
    await expect(root).toHaveAttribute('lang', 'pt-BR');
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b191d');
    await expect(page.getByRole('heading', { name: 'Projetos', exact: true })).toBeVisible();
    expect(await page.evaluate(() => [localStorage.getItem('webstpa-theme'), localStorage.getItem('webstpa-locale')]))
      .toEqual([null, null]);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(root).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Tema escuro' }).click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(root).toHaveAttribute('data-theme', 'light');
  });

  test('keeps preferences usable without localStorage or OPFS', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(() => {
      const blocked = () => { throw new DOMException('Blocked by test', 'SecurityError'); };
      Object.defineProperties(Storage.prototype, {
        getItem: { configurable: true, value: blocked },
        setItem: { configurable: true, value: blocked }
      });
      Object.defineProperty(StorageManager.prototype, 'getDirectory', { value: undefined, configurable: true });
    });
    await page.goto('./');
    const root = page.locator('html');
    await expect(root).toHaveAttribute('lang', 'pt-BR');
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('heading', { name: 'Armazenamento local indisponível' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
    await expect(page.getByRole('heading', { name: 'Local storage unavailable' })).toBeVisible();
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await page.getByRole('button', { name: 'User Guide', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Search the guide' }).fill('Editing is disabled');
    await page.getByRole('button', { name: /Editing is disabled/ }).click();
    await expect(page.getByText(/Do not clear site data/)).toBeVisible();
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    expect(errors).toEqual([]);
  });
});

test('uses Brazilian Portuguese throughout the analysis routes and their generated text', async ({ page }) => {
  await ready(page);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
  await page.getByRole('button', { name: 'Novo projeto', exact: true }).click();
  await dialog(page).getByLabel('Nome do projeto').fill('Análise de teste');
  await dialog(page).getByRole('button', { name: 'Criar projeto', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Análise de teste', exact: true })).toBeVisible();
  await expect(body(page).getByText('Ainda não há perdas.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar perda', exact: true }).click();
  await dialog(page).getByLabel('Descrição').fill('Perda de fluxo');
  await dialog(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(body(page).getByText('Perda de fluxo', { exact: true })).toBeVisible();

  const { file } = sampleProject();
  await dropProject(page, 'fixture.stpa', JSON.stringify(file));
  await expect(page.getByRole('heading', { name: file.project.name, exact: true })).toBeVisible();
  await dropProject(page, 'fixture.stpa', JSON.stringify(file));
  await dialog(page).getByRole('button', { name: 'Importar como cópia' }).click();
  await expect(page.getByRole('heading', { name: `${file.project.name} (cópia)`, exact: true })).toBeVisible();

  const modules = page.getByRole('navigation', { name: 'Módulos de análise' });
  await page.getByRole('button', { name: 'Tema escuro' }).click();
  await modules.getByRole('link', { name: '2. Estrutura de controle', exact: true }).click();
  const graph = page.getByRole('region', { name: 'Diagrama da estrutura de controle' });
  await expect(graph.locator('.svelte-flow')).toHaveClass(/\bdark\b/);
  await expect(graph.getByRole('button', { name: 'Ampliar', exact: true })).toBeVisible();
  await expect(graph.locator('.system-node[data-kind="controller"]').first()).toHaveCSS('background-color', 'rgb(25, 59, 53)');
  await page.getByText('Verificação de consistência', { exact: true }).click();
  await expect(body(page).getByText('Secondary: nenhuma ação de controle definida.', { exact: true })).toBeVisible();

  await modules.getByRole('link', { name: '3. Ações de controle inseguras', exact: true }).click();
  const matrix = page.getByRole('region', { name: 'Matriz de contexto das ações de controle inseguras' });
  await expect(matrix.getByRole('columnheader', { name: 'Não fornecida', exact: true })).toBeVisible();
  await expect(body(page).getByText(/Controller não fornece Open valve/)).toBeVisible();

  await modules.getByRole('link', { name: '4. Cenários de perda', exact: true }).click();
  await page.getByRole('button', { name: /Exibir cenários gerados/ }).click();
  await expect(body(page).getByText(/falha ao enviar uma ação de controle ou receber realimentação/)).toBeVisible();

  await modules.getByRole('link', { name: 'Rastreabilidade', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Perda', exact: true })).toBeVisible();
  await modules.getByRole('link', { name: 'STRIDE', exact: true }).click();
  await page.getByRole('button', { name: 'Exibir modelos de ameaça' }).click();
  await expect(body(page).getByText(/Adulteração — O fluxo de dados/)).toBeVisible();

  await modules.getByRole('link', { name: 'Negócio', exact: true }).click();
  await expect(body(page).getByRole('heading', { name: 'Requisitos de negócio', exact: true })).toBeVisible();
  await modules.getByRole('link', { name: 'Recursos e conflitos', exact: true }).click();
  await expect(page.getByLabel('Recurso compartilhado').locator('option:checked')).toHaveText('Aplicação');
  await expect(body(page).getByRole('heading', { name: 'Segurança operacional', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(body(page).getByRole('heading', { name: 'Recursos e conflitos', exact: true })).toBeVisible();
  await modules.getByRole('link', { name: 'Relatórios', exact: true }).click();
  await page.getByLabel('Tipo de relatório').selectOption('stride');
  await expect(body(page).getByRole('heading', { name: 'Relatório STRIDE', exact: true })).toBeVisible();
  await page.getByLabel('Tipo de relatório').selectOption('performance');
  await expect(body(page).getByRole('heading', { name: 'Relatório de desempenho e conflitos', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
  await expect(body(page).getByRole('heading', { name: 'Performance & Conflict Report', exact: true })).toBeVisible();
});

test('exports a light STPA diagram to PDF and print from the Portuguese dark theme', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.addInitScript(() => {
    window.print = () => { document.documentElement.dataset.printRequested = 'true'; };
  });
  await ready(page);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
  await page.getByRole('button', { name: 'Tema escuro' }).click();
  await page.getByRole('button', { name: 'Guia do usuário', exact: true }).click();
  await expect(page.locator('.user-guide')).toBeVisible();
  // This example has no attachments: any image in its PDF is the captured graph.
  await page.getByRole('button', { name: /Sistema de pouso de drone/ }).click();
  await expect(page.getByRole('heading', { name: 'Drone Landing System', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Relatórios', exact: true }).click();
  await expect(page.getByLabel('Tipo de relatório').locator('option:checked')).toHaveText('Relatório STPA');
  const graph = page.getByRole('region', { name: 'Diagrama da estrutura de controle' });
  await expect(graph).toHaveAttribute('data-theme', 'dark');

  const result = await download(page, page.getByRole('button', { name: 'Baixar PDF', exact: true }));
  expect(result.buffer.subarray(0, 5).toString()).toBe('%PDF-');
  expect(result.buffer.length).toBeGreaterThan(3000);
  expect(result.buffer.toString('latin1')).toMatch(/\/Subtype\s*\/Image/);
  expect(result.name.replaceAll('_', ' ')).toBe('Drone Landing System - Relatório STPA.pdf');
  await expect(graph).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Imprimir relatório' }).click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-print-requested', 'true');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(graph).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.user-guide')).toBeHidden();
  const diagram = page.getByRole('img', { name: 'Diagrama da estrutura de controle' });
  await expect(diagram).toBeVisible();
  await expect.poll(() => diagram.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1200);
  const sampled = await diagram.evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let controllerPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] === 233 && data[i + 1] === 246 && data[i + 2] === 242 && data[i + 3] === 255) controllerPixels++;
    }
    return { background: [...data.slice(0, 4)], controllerPixels };
  });
  expect(sampled.background).toEqual([247, 251, 250, 255]);
  expect(sampled.controllerPixels).toBeGreaterThan(100);
  await expect(page.locator('.print-report')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('.report-section h3').first()).toHaveCSS('color', 'rgb(16, 86, 76)');
  expect(errors).toEqual([]);
});

test('updates an open editor after a language change without losing the draft', async ({ page, context }) => {
  await ready(page);
  await page.getByRole('button', { name: 'New Project' }).click();
  await dialog(page).getByLabel('Project name').fill('Keep this draft');
  await dialog(page).getByLabel('Description').fill('Original project text');

  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
  const name = dialog(page).getByLabel('Nome do projeto');
  await expect(dialog(page).getByRole('heading', { name: 'Novo projeto' })).toBeVisible();
  await expect(name).toHaveValue('Keep this draft');
  await expect(dialog(page).getByLabel('Descrição')).toHaveValue('Original project text');

  await name.fill('x'.repeat(501));
  await dialog(page).getByRole('button', { name: 'Criar projeto', exact: true }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Nome: Valor acima do limite permitido (≤ 500 caracteres)');
  await name.fill('Keep this draft');
  await dialog(page).getByRole('button', { name: 'Criar projeto', exact: true }).click();
  await expect(body(page).getByRole('heading', { name: 'Keep this draft', exact: true })).toBeVisible();
  await expect(body(page).getByText('Original project text', { exact: true })).toBeVisible();
});
