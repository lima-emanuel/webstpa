import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { test } from './fixtures';
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';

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
  expect(JSON.parse(exported.buffer.toString()).tables.losses).toHaveLength(1);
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
    await upload(target, open, exported);
    await dialog(target).getByRole('button', { name: 'Import as a Copy' }).click();
    await expect(target.getByRole('heading', { name: 'Portable analysis (copy)' })).toBeVisible();
    await upload(target, open, exported);
    await dialog(target).getByRole('button', { name: 'Overwrite Existing Project' }).click();
    await expect(target.getByRole('heading', { name: 'Portable analysis', exact: true })).toBeVisible();
    await target.getByRole('link', { name: 'Projects', exact: true }).click();
    await expect(target.getByRole('link', { name: 'Portable analysis (copy)', exact: true })).toBeVisible();
  } finally { await second.close(); }
});

test('exports and atomically restores a SQLite workspace backup', async ({ page, context }) => {
  await fileFallback(context);
  await ready(page);
  await create(page, 'Workspace backup test');
  await addLoss(page, 'Backup checkpoint.');
  await page.getByRole('button', { name: 'Workspace backup', exact: true }).click();
  const backup = await download(page, dialog(page).getByRole('button', { name: 'Download SQLite Backup' }));
  expect(backup.buffer.subarray(0, 15).toString()).toBe('SQLite format 3');
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();
  await addLoss(page, 'Not in the backup.');
  await page.getByRole('button', { name: 'Workspace backup', exact: true }).click();
  await upload(page, dialog(page).getByRole('button', { name: 'Choose Backup' }), backup, 'application/vnd.sqlite3');
  await dialog(page).getByRole('button', { name: 'Replace Workspace' }).click();
  await expect(page.getByRole('link', { name: 'Workspace backup test' })).toBeVisible();
  await page.getByRole('link', { name: 'Workspace backup test' }).click();
  await expect(body(page).getByText('Backup checkpoint.')).toBeVisible();
  await expect(body(page).getByText('Not in the backup.')).toHaveCount(0);
});

test('loads examples, edits STPA, STRIDE and conflicts, and exports all reports offline', async ({ page, context }) => {
  await fileFallback(context);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistration().then((registration) =>
    Boolean(registration?.active)))).toBe(true);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();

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

test('blocks editing instead of using volatile storage when OPFS is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(StorageManager.prototype, 'getDirectory', { value: undefined, configurable: true });
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Local storage unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Project' })).toHaveCount(0);
});
