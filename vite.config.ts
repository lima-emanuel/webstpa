import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { withPwa } from '@vite-pwa/sveltekit';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => {
  const path = command === 'serve' && !process.argv.includes('preview') ? '' : process.env.BASE_PATH ?? '';
  if (path && !path.startsWith('/')) throw new Error('BASE_PATH must begin with /.');
  const base = path as '' | `/${string}`;
  return {
    plugins: [
      tailwindcss(),
      withPwa({
        preprocess: vitePreprocess(),
        adapter: adapter(),
        router: { type: 'hash' },
        paths: { base, relative: false }
      }, {
        registerType: 'prompt',
        injectRegister: false,
        maximumFileSizeToCacheInBytes: 4.25 * 1024 * 1024,
        manifest: {
          id: './',
          start_url: './',
          scope: './',
          name: 'WebSTPA — Safety, Security & Conflict Analysis',
          short_name: 'WebSTPA',
          display: 'standalone',
          background_color: '#f3f6f7',
          theme_color: '#123036',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
          ],
          file_handlers: [{ action: './', accept: { 'application/json': ['.stpa'] } }]
        },
        generateSW: {
          clientsClaim: true,
          navigateFallback: `${base}/`,
          globPatterns: ['client/**/*.{js,css,html,ico,png,jpg,svg,webp,webmanifest,wasm,stpa}']
        }
      })
    ],
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    worker: { format: 'es' }
  };
});
