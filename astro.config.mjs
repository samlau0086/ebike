import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://www.example.com',
  i18n: { defaultLocale: 'en', locales: ['en', 'zh', 'hi', 'pt'], routing: { prefixDefaultLocale: false } }
});
