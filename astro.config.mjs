import { renameSync, rmdirSync } from 'node:fs';
import { verifyBuild } from './scripts/verify-build.mjs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://store.vector123.com',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    sitemap({ filter: url => !/\/404(?:\.html|\/)?$/.test(url) }),
    {
      name: 'pages-static-output',
      hooks: {
        'astro:build:done': ({dir}) => {
          verifyBuild(dir);
          // Astro only special-cases the root 404. Pages looks for the nearest 404.html.
          renameSync(new URL('zh-cn/404/index.html', dir), new URL('zh-cn/404.html', dir));
          rmdirSync(new URL('zh-cn/404/', dir));
        }
      }
    }
  ],
  vite: { plugins: [tailwindcss()] },
});
