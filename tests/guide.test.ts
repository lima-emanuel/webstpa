import { expect, test } from 'vitest';
import { manuals, related, searchGuide, sections, topics } from '../src/lib/guide/catalog';
import { getMessages, locales } from '../src/lib/i18n/catalog';

test('the guide orders every project module and both editions use the same complete outline', () => {
  expect(sections).toEqual(['discover', 'onboard', 'learn', 'apply', 'master', 'resolve']);
  const ids = topics.map(topic => topic.id);
  expect(new Set(ids).size).toBe(46);
  expect(ids[0]).toBe('overview');
  expect(ids.at(-1)).toBe('connection');
  expect(topics.filter(t => t.stage === 'learn').map(t => t.id)).toEqual(expect.arrayContaining([
    'step1', 'step2', 'step3', 'step4', 'traceability', 'stride', 'business', 'performance', 'reports'
  ]));
  for (const [source, links] of Object.entries(related)) {
    expect(ids).toContain(source);
    for (const target of links) {
      expect(ids).toContain(target);
      expect(target).not.toBe(source);
    }
  }
  for (const locale of locales) {
    const manual = manuals[locale];
    expect(Object.keys(manual.articles).sort()).toEqual([...ids].sort());
    expect(Object.keys(manual.stages)).toEqual(sections);
    expect(getMessages(locale).shell.guide).toBe(locale === 'en' ? 'User Guide' : 'Guia do usuário');
    for (const id of ids) {
      const { title, blocks } = manual.articles[id];
      expect(title.trim()).not.toBe('');
      expect(blocks.length).toBeGreaterThan(0);
      expect(blocks.map(block => typeof block === 'string' ? 'text' : Object.keys(block)[0]))
        .toEqual(manuals.en.articles[id].blocks.map(block => typeof block === 'string' ? 'text' : Object.keys(block)[0]));
      for (const [index, block] of blocks.entries()) {
        const lines = typeof block === 'string' ? [block] : Object.values(block).flat(2);
        const source = manuals.en.articles[id].blocks[index];
        if (typeof source !== 'string') expect(lines).toHaveLength(Object.values(source).flat(2).length);
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) expect(line.trim()).not.toMatch(/^(?:TODO|TBD|)$/i);
      }
    }
  }
});

test.each(locales)('guide warns before replacement and names the actual controls in %s', locale => {
  const { save, reports, business, rescope } = manuals[locale].articles;
  const m = getMessages(locale);
  const restore = save.blocks.findIndex(block => typeof block !== 'string' && 'steps' in block);
  expect(save.blocks[restore - 1]).toEqual({ warning: expect.stringContaining('128 MiB') });
  expect(save.blocks[restore]).toEqual({ steps: expect.arrayContaining([
    expect.stringContaining(m.shell.chooseBackup), expect.stringContaining(m.shell.replace)
  ]) });
  const attachments = reports.blocks.findIndex(block => typeof block === 'string' && block.includes(m.reports.attachments));
  expect(reports.blocks[attachments - 1]).toEqual({ warning: expect.stringContaining(m.reports.removeAttachment) });
  expect(business.blocks).toContainEqual(expect.stringContaining(m.common.performance));
  expect(rescope.blocks).toContainEqual(expect.stringContaining(m.step3.rescope('NH-1')));
});

test('search matches localized headings, instructions, warnings and tables without accents or case', () => {
  const find = (query: string) => searchGuide(manuals['pt-BR'], query).map(t => t.id);
  expect(find('VALVULA vazao')).toContain('valve');
  expect(find('elevacao de privilegio')).toContain('stride');
  expect(find('substituir area')).toContain('restore');
  expect(find('solucao de problemas')).toHaveLength(15);
  expect(find('withholding')).toEqual([]);
  expect(searchGuide(manuals.en, 'withholding').map(t => t.id)).toContain('rules');
});
