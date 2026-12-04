import { pageTranslations } from './page-translations.mjs';
import { uiTranslations } from './ui-translations.mjs';

export const locales = ['en', 'zh', 'hi', 'pt'];
export const normalizeLocale = lang => locales.includes(lang) ? lang : 'en';

// 添加前端语言前缀；调用方负责确保目标路由确实生成。
export function localizePath(path, lang = 'en') {
  if (!/^\/(?!\/)/.test(path)) return path;
  const locale = normalizeLocale(lang);
  const clean = path.replace(/^\/(?:zh|hi|pt)(?=\/|$)/, '') || '/';
  return locale === 'en' ? clean : `/${locale}${clean}`;
}

export function languagePath(path, lang, productLanguages) {
  if (productLanguages) return productLanguages[normalizeLocale(lang)] || localizePath('/products/', lang);
  const clean = path.replace(/^\/(?:zh|hi|pt)(?=\/|$)/, '') || '/';
  if (/^\/(?:$|about\/$|contact\/$|oem-odm\/$|search\/$|products\/$|product-category\/)/.test(clean)) return localizePath(clean, lang);
  return localizePath('/', lang);
}

export function translate(lang, source, values = {}) {
  const locale = normalizeLocale(lang);
  const row = pageTranslations[source] || uiTranslations[source];
  const index = { zh: 0, hi: 1, pt: 2 }[locale];
  const text = locale === 'en' ? source : row?.[index] ?? source;
  return text.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(values, key) ? String(values[key]) : match);
}

export const translator = lang => (source, values) => translate(lang, source, values);
