import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';

// Nepali is served at /, English at /en/.
export default defineConfig({
  site: 'https://koshi-labs.github.io',
  base: '/nepal-who-puts-whom',
  integrations: [svelte()],
  i18n: { defaultLocale: 'ne', locales: ['ne', 'en'] },
});
