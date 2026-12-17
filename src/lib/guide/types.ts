export const stages = {
  discover: ['overview', 'workflow', 'storage', 'examples'],
  onboard: ['interface', 'preferences', 'projects', 'import', 'save', 'offline'],
  learn: ['records', 'step1', 'step2', 'step3', 'step4', 'traceability', 'stride', 'business', 'performance', 'reports', 'search', 'methodology'],
  apply: ['valve', 'satellite', 'tradeoff'],
  master: ['rules', 'matrix', 'diagram', 'sharing', 'review', 'shortcuts'],
  resolve: ['blocked', 'tabs', 'missing', 'invalid', 'permission', 'duplicate', 'restore', 'empty', 'rescope', 'scenarios', 'signals', 'allocations', 'gaps', 'export', 'connection']
} as const;

export type Stage = keyof typeof stages;
export type Topic = typeof stages[Stage][number];
export type Block = string | { heading: string } | { warning: string } | { steps: string[] }
  | { list: string[] } | { table: [string, string][] };
export type Article = { title: string; blocks: Block[] };
export type Manual = {
  stages: Record<Stage, string>;
  articles: Record<Topic, Article>;
};

export function article(title: string, ...blocks: Block[]): Article {
  return { title, blocks };
}
