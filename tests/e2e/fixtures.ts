import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, type BrowserContext } from '@playwright/test';

export const test = base.extend<{ newProfile: () => Promise<BrowserContext> }>({
  newProfile: async ({ browser, browserName, baseURL, viewport, locale, colorScheme }, use) => {
    const contexts: BrowserContext[] = [];
    const profiles: string[] = [];
    try {
      await use(async () => {
      const settings = { baseURL, viewport, locale, colorScheme, acceptDownloads: true };
        let context: BrowserContext;
        if (browserName === 'webkit') {
          // WebKit disables OPFS for ephemeral browsing sessions. A real test
          // profile exercises the same storage behavior as a regular Safari window.
          const profile = await mkdtemp(join(tmpdir(), 'webstpa-webkit-'));
          profiles.push(profile);
          context = await browser.browserType().launchPersistentContext(profile, settings);
        } else {
          context = await browser.newContext(settings);
        }
        contexts.push(context);
        return context;
      });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
      await Promise.all(profiles.map((profile) => rm(profile, { recursive: true, force: true })));
    }
  },
  context: async ({ newProfile }, use) => {
    await use(await newProfile());
  }
});
