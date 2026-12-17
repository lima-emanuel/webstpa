import type { Locale } from '../i18n/types';
import { stages, type Manual, type Stage, type Topic } from './types';
import { en } from './en';
import { ptBr } from './pt-br';

export const manuals: Record<Locale, Manual> = { en, 'pt-BR': ptBr };
export const sections = Object.keys(stages) as Stage[];
export const topics = sections.flatMap((stage, index) => {
  const ids: readonly Topic[] = stages[stage];
  return ids.map((id, i) => ({ id, stage, number: `${index + 1}.${i + 1}` }));
});

export const related: Partial<Record<Topic, Topic[]>> = {
  overview: ['examples', 'valve'], workflow: ['step1', 'traceability'], storage: ['save', 'missing'],
  examples: ['satellite', 'duplicate'], interface: ['search', 'shortcuts'], projects: ['import', 'valve'],
  import: ['invalid', 'duplicate'], save: ['permission', 'restore'], offline: ['tabs', 'connection'],
  records: ['rescope'], step1: ['valve', 'gaps'], step2: ['diagram', 'signals'],
  step3: ['rules', 'matrix', 'empty'], step4: ['scenarios', 'valve'], traceability: ['gaps', 'review'],
  stride: ['satellite', 'signals', 'sharing'], business: ['tradeoff'], performance: ['allocations', 'tradeoff'],
  reports: ['export', 'review'], search: ['traceability'], methodology: ['workflow'],
  valve: ['rules', 'reports'], satellite: ['tradeoff', 'sharing'], tradeoff: ['performance', 'review'],
  rules: ['rescope'], matrix: ['rescope'], diagram: ['step2'], sharing: ['allocations'],
  review: ['save'], blocked: ['storage'], tabs: ['offline'], missing: ['import', 'restore'],
  invalid: ['save'], permission: ['save'], duplicate: ['import'], restore: ['save'],
  empty: ['step2', 'matrix'], rescope: ['rules'], scenarios: ['step3'], signals: ['stride'],
  allocations: ['performance'], gaps: ['traceability'], export: ['reports'], connection: ['offline']
};

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function searchGuide(manual: Manual, query: string) {
  const words = normalize(query).trim().split(/\s+/);
  return topics.filter(({ id, stage, number }) => {
    const { title, blocks } = manual.articles[id];
    const body = blocks.map(block => typeof block === 'string' ? block : Object.values(block).flat(2).join(' '));
    const text = normalize([number, manual.stages[stage], title, ...body].join(' '));
    return words.every(word => text.includes(word));
  });
}
