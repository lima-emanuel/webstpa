import { expect, type Page } from '@playwright/test';
import { getMessages, locales } from '../../src/lib/i18n/catalog';
import { test } from './fixtures';

const guide = (page: Page) => page.locator('.user-guide');
const openGuide = async (page: Page) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New Project' })).toBeVisible();
  await page.getByRole('button', { name: 'User Guide', exact: true }).click();
  await expect(guide(page).getByText('What is WebSTPA?')).toBeVisible();
};

test('guide shares the desktop with an editable project, retains its place and does not change the route', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openGuide(page);
  const panel = guide(page);
  const main = page.getByRole('main');
  const width = () => main.evaluate(node => node.clientWidth);
  const original = page.url();
  const both = await width();
  expect(await panel.evaluate(node => getComputedStyle(node).position)).toBe('sticky');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await panel.getByRole('button', { name: /Next/ }).click();
  await expect(panel.getByText('How the analysis fits together')).toBeVisible();
  await panel.getByRole('button', { name: /Previous/ }).click();
  await panel.getByRole('button', { name: 'Contents' }).click();
  await panel.locator('summary').filter({ hasText: 'Apply' }).click();
  await panel.getByRole('button', { name: /prevent loss of cooling flow/ }).click();
  const reader = panel.getByRole('region');
  await reader.evaluate(el => el.scrollTop = 240);
  await expect.poll(() => reader.evaluate(el => el.scrollTop)).toBe(240);
  await panel.getByRole('button', { name: 'Close user guide' }).click();
  const trigger = page.getByRole('button', { name: 'User Guide', exact: true });
  await expect(trigger).toBeFocused();
  expect(await width()).toBeGreaterThan(both);
  await trigger.click();
  await expect.poll(() => reader.evaluate(el => el.scrollTop)).toBe(240);
  await expect(page).toHaveURL(original);

  await main.getByRole('button', { name: 'New Project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Project name').fill('Cooling loop');
  await dialog.getByRole('button', { name: 'Create Project' }).click();
  await main.getByRole('link', { name: /Control Structure/ }).click();
  await expect(main.getByRole('button', { name: 'Add Component' })).toBeVisible();
  await page.getByRole('button', { name: 'Methodology' }).click();
  await expect(dialog.locator('img').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => reader.evaluate(el => el.scrollTop)).toBe(240);

  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(page.locator('.sidebar')).toHaveCSS('width', '64px');
  expect(await width()).toBeGreaterThan(both);
  await trigger.hover();
  await expect(page.getByRole('tooltip')).toHaveText('User Guide');
  await trigger.click();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(page.getByText('Resources', { exact: true })).toBeVisible();
});

test('guide waits for a project draft across the dialog breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openGuide(page);
  const panel = guide(page);
  await panel.getByRole('button', { name: /prevent loss of cooling flow/ }).click();
  const article = panel.getByRole('region', { name: /prevent loss of cooling flow/ });
  await article.evaluate(node => node.scrollTop = 240);
  const name = page.getByLabel('Project name', { exact: true });
  const trigger = page.getByRole('button', { name: 'User Guide', exact: true });
  await page.getByRole('button', { name: 'New Project' }).click();
  await name.fill('Cooling');
  await page.setViewportSize({ width: 1050, height: 720 });
  await expect(page.locator('aside.user-guide')).toHaveCount(0);
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Cooling');
  await name.press('End');
  await name.pressSequentially(' loop');
  await page.getByRole('button', { name: 'Create Project' }).click();
  await expect(page.getByRole('dialog', { name: 'User Guide' })).toBeVisible();
  await expect.poll(() => article.evaluate(node => node.scrollTop)).toBe(240);
  await panel.getByRole('button', { name: 'Close user guide' }).click();
  await expect(trigger).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Cooling loop' })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await trigger.click();
  await expect(article).toBeVisible();
  await page.getByRole('button', { name: 'New Project' }).click();
  await name.fill('Cancel this draft');
  await page.setViewportSize({ width: 1050, height: 720 });
  await expect(panel).toHaveCount(0);
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(name).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'User Guide' })).toBeVisible();
  await expect.poll(() => article.evaluate(node => node.scrollTop)).toBe(240);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

for (const locale of locales) {
  test(`dashboard copy and project status fit between both sidebars in ${locale}`, async ({ page }) => {
    await openGuide(page);
    const m = getMessages(locale);
    await page.getByRole('combobox', { name: 'Language' }).selectOption(locale);
    const create = page.getByRole('button', { name: m.dashboard.newProject });
    await expect(create).toBeVisible();
    for (const width of [1344, 1345, 1346, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const diagram = await page.locator('.banner-diagram').boundingBox();
      const container = await page.locator('.app-content').evaluate(node => node.getBoundingClientRect().width);
      expect(Boolean(diagram), `diagram at ${width}px`).toBe(container > 730);
      if (diagram) {
        const right = await page.locator('.banner-copy p').evaluate(node => node.getBoundingClientRect().right);
        expect(right, `banner at ${width}px`).toBeLessThanOrEqual(diagram.x);
      }
    }

    await create.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(m.dashboard.projectName).fill('B'.repeat(40));
    await dialog.getByLabel(m.common.description).fill('A'.repeat(80));
    await dialog.getByRole('button', { name: m.dashboard.createProject }).click();
    const status = page.getByText(m.projectNav.saved, { exact: true });
    await expect(status).toBeVisible();
    const mainRight = await page.getByRole('main').evaluate(node => node.getBoundingClientRect().right);
    expect(await status.evaluate(node => node.getBoundingClientRect().right)).toBeLessThanOrEqual(mainRight);
    expect(await page.locator('.project-title').evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0);
  });
}

test('guide follows language changes, searches localized text and leaves narrow layouts intact', async ({ page, context }) => {
  await openGuide(page);
  const panel = guide(page);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
  await expect(panel.getByText('Para que serve o WebSTPA?')).toBeVisible();
  const search = panel.getByRole('searchbox');
  await search.fill('abcXYZ123');
  await expect(panel.getByRole('status')).toHaveText(/Nenhum tópico/);
  await search.fill('valvula vazao');
  await panel.getByRole('button', { name: /evite a perda/ }).click();
  await page.getByRole('button', { name: 'Tema escuro' }).click();
  for (const width of [1920, 1440, 1051, 1050, 730, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(page.getByRole(width > 1050 ? 'complementary' : 'dialog', { name: 'Guia do usuário' })).toBeVisible();
    await expect(panel.getByText(/Exercício: evite a perda/)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width <= 1050) await expect(panel).toHaveCSS('width', width + 'px');
  }
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
  await expect(panel.getByText(/Exercise: prevent loss/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await page.getByRole('button', { name: 'User Guide', exact: true }).click();
  await expect(panel.getByText(/Exercise: prevent loss/)).toBeVisible();
  await panel.getByRole('button', { name: 'Close user guide' }).click();
  await expect(page.getByRole('button', { name: 'New Project' })).toBeVisible();
});
