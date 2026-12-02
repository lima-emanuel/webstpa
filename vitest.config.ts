import { defineConfig, mergeConfig } from 'vitest/config';
import appConfig from './vite.config.ts';

export default defineConfig((environment) => mergeConfig(appConfig(environment), {
  test: { include: ['tests/**/*.test.ts'] }
}));
