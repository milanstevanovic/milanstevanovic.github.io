// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://milvent.rs',
  trailingSlash: 'always',

  // Old Hugo utility pages.
  redirects: {
    '/archives/': '/posts/',
    '/tags/': '/posts/',
    '/categories/': '/posts/',
  },

  image: {
    // Covers and Markdown images get srcset/sizes and never upscale.
    layout: 'constrained',
    responsiveStyles: true,
  },

  vite: {
    plugins: [tailwindcss()],
  },

  // /bonus/ is unlisted: keep it out of the sitemap.
  integrations: [sitemap({ filter: (page) => !page.endsWith('/bonus/') })],
});
