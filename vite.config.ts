import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

const DEFAULT_UMAMI_WEBSITE_ID = 'ccb9b10d-8519-433b-9834-8716d9e98fce';
const SAFE_WEBSITE_ID_REGEX = /^[a-zA-Z0-9-]+$/;

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawWebsiteId = (env.VITE_UMAMI_WEBSITE_ID ?? DEFAULT_UMAMI_WEBSITE_ID).trim();
  const umamiWebsiteId = SAFE_WEBSITE_ID_REGEX.test(rawWebsiteId) ? rawWebsiteId : '';

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-umami-analytics',
        apply: 'build',
        transformIndexHtml() {
          if (!umamiWebsiteId) {
            return [];
          }
          return [
            {
              tag: 'script',
              attrs: {
                defer: true,
                src: 'https://cloud.umami.is/script.js',
                'data-website-id': umamiWebsiteId,
              },
              injectTo: 'head',
            },
          ];
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
